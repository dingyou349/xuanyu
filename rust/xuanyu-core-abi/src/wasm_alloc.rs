use std::alloc::{GlobalAlloc, Layout};
use std::ptr::null_mut;

// The standalone browser module links Emscripten libc. Swiss registers
// on-demand ephemeris files through libc while Rust buffers are still live.
// Rust's wasm32-unknown-unknown allocator grows linear memory independently of
// libc's program break, so the two heaps can overlap as historical files load.
struct BrowserAllocator;

#[global_allocator]
static BROWSER_ALLOCATOR: BrowserAllocator = BrowserAllocator;

extern "C" {
    fn malloc(size: usize) -> *mut u8;
    fn free(pointer: *mut u8);
    fn posix_memalign(pointer: *mut *mut u8, alignment: usize, size: usize) -> i32;
}

// SAFETY: both libc allocation routines return storage for the requested size
// with the alignment below. Both release that storage with the same libc free.
unsafe impl GlobalAlloc for BrowserAllocator {
    unsafe fn alloc(&self, layout: Layout) -> *mut u8 {
        if layout.align() <= std::mem::align_of::<u64>() {
            return unsafe { malloc(layout.size()) };
        }
        let mut pointer = null_mut();
        if unsafe { posix_memalign(&mut pointer, layout.align(), layout.size()) } == 0 {
            pointer
        } else {
            null_mut()
        }
    }

    unsafe fn dealloc(&self, pointer: *mut u8, _layout: Layout) {
        unsafe { free(pointer) };
    }
}
