//! Source HTTP workers retain Swiss's decoded tables between requests, even
//! when the host is a browser running all synchronous calls on one thread.
use super::{WorkerFiles, REFERENCE_REQUEST, STANDALONE_SESSION_ACTIVE, WORKER_FILES};
use std::cell::{Cell, RefCell};
use std::collections::VecDeque;
use std::num::NonZeroUsize;
#[cfg(not(target_arch = "wasm32"))]
use std::sync::Condvar;
use std::sync::{Arc, Mutex, OnceLock};

// SAFETY: xuanyu_swe_take_worker_files removes the malloc-owned coefficient
// buffers from Swiss before swe_close. The snapshot contains no file handles,
// thread-local pointers or borrowed storage. Only its exclusive owner restores
// or frees it, and restoration into live Swiss state uses the session lock.
unsafe impl Send for WorkerFiles {}

thread_local! {
    static ON_WORKER: Cell<bool> = const { Cell::new(false) };
    static FORWARD_TO: RefCell<Option<Arc<ReferenceWorkerPool>>> = const { RefCell::new(None) };
}
static DEFAULT: OnceLock<Arc<ReferenceWorkerPool>> = OnceLock::new();

#[cfg(target_arch = "wasm32")]
pub(super) fn reset() {
    // Preload/reset is only allowed outside an active calculation. Detached
    // Swiss tables belong to the previous in-memory file payload.
    if let Some(pool) = DEFAULT.get() {
        let mut idle = pool.idle.lock().unwrap_or_else(|error| error.into_inner());
        for files in idle.iter_mut() {
            *files = None;
        }
    }
    WORKER_FILES.with(|slot| *slot.borrow_mut() = None);
}

/// A Java controller can call several independent CherryPy handlers. Each
/// forwarded request takes a worker from the same queue as direct Python HTTP.
pub fn on_reference_python_worker<T: Send>(calculate: impl FnOnce() -> T) -> T {
    let pool = FORWARD_TO.with(|pool| pool.borrow().clone());
    match pool {
        Some(pool) => pool.run(calculate),
        None => calculate(),
    }
}

/// A source worker's file state follows its place in the ready queue even if
/// the host executor happens to reuse the same OS thread for every request.
pub struct ReferenceWorkerPool {
    idle: Mutex<VecDeque<Option<WorkerFiles>>>,
    #[cfg(not(target_arch = "wasm32"))]
    ready: Condvar,
}

impl ReferenceWorkerPool {
    // server.thread_pool in the designated WebChartSrv release.
    pub const SOURCE_WORKERS: NonZeroUsize = NonZeroUsize::new(30).unwrap();

    pub fn configured() -> Self {
        let size = std::env::var("XUANYU_REFERENCE_PYTHON_WORKERS")
            .ok()
            .and_then(|value| value.parse::<NonZeroUsize>().ok())
            .filter(|size| *size <= Self::SOURCE_WORKERS)
            .unwrap_or(Self::SOURCE_WORKERS);
        Self::new(size)
    }

    pub fn current() -> Arc<Self> {
        FORWARD_TO
            .with(|pool| pool.borrow().clone())
            .unwrap_or_else(|| DEFAULT.get_or_init(|| Arc::new(Self::configured())).clone())
    }

    pub fn new(size: NonZeroUsize) -> Self {
        Self {
            idle: Mutex::new(std::iter::repeat_with(|| None).take(size.get()).collect()),
            #[cfg(not(target_arch = "wasm32"))]
            ready: Condvar::new(),
        }
    }

    /// Bind the downstream pool without consuming a Python worker for Java.
    pub fn controller<T>(self: &Arc<Self>, calculate: impl FnOnce() -> T) -> T {
        struct Restore(Option<Arc<ReferenceWorkerPool>>);
        impl Drop for Restore {
            fn drop(&mut self) {
                FORWARD_TO.replace(self.0.take());
            }
        }
        let _restore = Restore(FORWARD_TO.replace(Some(self.clone())));
        calculate()
    }

    /// Run one synchronous calculation on a blocking thread. Nested work stays
    /// on the same worker. The result cannot carry a thread-bound Swiss session.
    pub fn run<T: Send>(&self, calculate: impl FnOnce() -> T) -> T {
        // Never wait for a worker while already holding the Swiss session lock.
        if ON_WORKER.get()
            || STANDALONE_SESSION_ACTIVE.get()
            || REFERENCE_REQUEST.with(|slot| slot.borrow().upgrade().is_some())
        {
            return calculate();
        }
        let idle = self.idle.lock().unwrap_or_else(|error| error.into_inner());
        #[cfg(not(target_arch = "wasm32"))]
        let mut idle = self
            .ready
            .wait_while(idle, |slots| slots.is_empty())
            .unwrap_or_else(|error| error.into_inner());
        // A WASI instance executes one synchronous call at a time. Nested
        // requests returned above, so its queue always contains a ready slot.
        #[cfg(target_arch = "wasm32")]
        let mut idle = idle;
        let files = idle.pop_front().expect("a worker is ready");
        drop(idle);
        let _lease = Lease {
            pool: self,
            previous: WORKER_FILES.replace(files),
        };
        ON_WORKER.set(true);
        calculate()
    }
}

struct Lease<'a> {
    pool: &'a ReferenceWorkerPool,
    previous: Option<WorkerFiles>,
}

impl Drop for Lease<'_> {
    fn drop(&mut self) {
        let finished = WORKER_FILES.replace(self.previous.take());
        ON_WORKER.set(false);
        self.pool
            .idle
            .lock()
            .unwrap_or_else(|error| error.into_inner())
            .push_back(finished);
        #[cfg(not(target_arch = "wasm32"))]
        self.pool.ready.notify_one();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn nested_or_panicking_work_returns_its_single_slot() {
        let pool = ReferenceWorkerPool::new(NonZeroUsize::MIN);
        let result =
            std::panic::catch_unwind(|| pool.run(|| pool.run(|| panic!("calculation failed"))));
        assert!(result.is_err());
        assert!(!ON_WORKER.get());
        assert_eq!(pool.idle.lock().unwrap().len(), 1);
        assert_eq!(pool.run(|| 42), 42);
    }

    #[test]
    fn existing_swiss_request_never_waits_for_a_pool_worker() {
        let pool = ReferenceWorkerPool::new(NonZeroUsize::MIN);
        crate::with_reference_ephemeris_request(crate::ReferenceEphemerisPolicy::Fast, || {
            pool.run(|| assert_eq!(pool.idle.lock().unwrap().len(), 1));
            Ok(())
        })
        .unwrap();
    }

    #[test]
    fn forwarding_leases_one_worker_per_child_and_restores_the_outer_pool() {
        let first = Arc::new(ReferenceWorkerPool::new(NonZeroUsize::MIN));
        let second = Arc::new(ReferenceWorkerPool::new(NonZeroUsize::MIN));
        first.controller(|| {
            assert_eq!(first.idle.lock().unwrap().len(), 1);
            let panic = std::panic::catch_unwind(|| {
                second.controller(|| {
                    on_reference_python_worker(|| {
                        assert_eq!(second.idle.lock().unwrap().len(), 0);
                        panic!("failed downstream calculation");
                    });
                })
            });
            assert!(panic.is_err());
            assert_eq!(second.idle.lock().unwrap().len(), 1);
            assert!(Arc::ptr_eq(&ReferenceWorkerPool::current(), &first));
            on_reference_python_worker(|| assert_eq!(first.idle.lock().unwrap().len(), 0));
            assert_eq!(first.idle.lock().unwrap().len(), 1);
        });
    }
}
