/* Keep the pinned Swiss source unmodified. Its segment-header reader is
 * private to this translation unit. All calls are made under the session lock. */
#include "xuanyu_swiss_io.h"
#include "sweph.c"

/* The three time-sliced files are independent: even the planet and Moon
 * files can be on opposite sides of a six-century boundary. Numbered
 * asteroid files are object-specific and do not have adjacent time slices. */
static void file_spans(double spans[3][2]) {
  int slot;
  for (slot = 0; slot < 3; slot++) {
    const struct file_data *file = &swed.fidat[slot];
    spans[slot][0] = file->fptr == NULL ? 0 : file->tfstart;
    spans[slot][1] = file->fptr == NULL ? 0 : file->tfend;
  }
}

static int restore_headers(const double spans[3][2]) {
  static const int bodies[] = {SEI_EMB, SEI_MOON, SEI_CERES};
  double current[3][2];
  int slot;
  file_spans(current);
  if (memcmp(current, spans, sizeof(current)) == 0)
    return OK;

  /* swe_set_ephe_path has initialized the current package. Release its
   * default J2000 tables and their derived positions before installing the
   * headers that the source worker would still have open. */
  swi_close_keep_topo_etc();
  for (slot = 0; slot < 3; slot++) {
    struct file_data *file = &swed.fidat[slot];
    char name[AS_MAXCH];
    double start = spans[slot][0], end = spans[slot][1];
    if (start == end)
      continue;
    swi_gen_filename(start + (end - start) / 2, bodies[slot], name);
    file->fptr = swi_fopen(slot, name, swed.ephepath, NULL);
    if (file->fptr == NULL || read_const(slot, NULL) != OK ||
        file->tfstart != start || file->tfend != end) {
      /* A package can have changed since the previous request. The caller
       * reinstalls the ordinary ephemeris path in this case. */
      swi_close_keep_topo_etc();
      return ERR;
    }
  }
  if (swed.fidat[SEI_FILE_MOON].fptr != NULL)
    swi_set_tid_acc(0, 0, swed.fidat[SEI_FILE_MOON].sweph_denum, NULL);
  return OK;
}

/* sweph keeps a decoded polynomial per body, including outer-planet segments
 * that outlive a change of the shared planet file. Only take its malloc-owned
 * coefficient buffer immediately before swe_close and retain its last raw
 * J2000 evaluation. Swiss still owns all files, reference ellipses, observer
 * settings and apparent positions. */
struct worker_segment {
  double *coefficients;
  double start, end;
  int ncoe, neval;
  double evaluation_time, position[6];
  int32 ephemeris;
  int32 xflgs;
};

struct worker_files {
  double spans[3][2];
  struct worker_segment segments[SEI_NPLANETS];
};

struct worker_files *xuanyu_swe_take_worker_files(void) {
  int slot, index;
  struct worker_files *worker = calloc(1, sizeof(*worker));
  if (worker == NULL)
    return NULL;
  file_spans(worker->spans);
  for (slot = 0; slot < 3; slot++) {
    const struct file_data *file = &swed.fidat[slot];
    for (index = 0; file->fptr != NULL && index < file->npl; index++) {
      int body = file->ipl[index];
      struct plan_data *planet;
      struct worker_segment *segment;
      if (body < 0 || body >= SEI_NPLANETS || body == SEI_ANYBODY)
        continue;
      planet = &swed.pldat[body];
      segment = &worker->segments[body];
      segment->coefficients = planet->segp;
      segment->start = planet->tseg0;
      segment->end = planet->tseg1;
      segment->ncoe = planet->ncoe;
      segment->neval = planet->neval;
      segment->evaluation_time = planet->teval;
      segment->ephemeris = planet->iephe;
      segment->xflgs = planet->xflgs;
      memcpy(segment->position, planet->x, sizeof(planet->x));
      planet->segp = NULL;
    }
  }
  return worker;
}

int xuanyu_swe_restore_worker_files(struct worker_files *worker) {
  int body;
  if (restore_headers(worker->spans) != OK)
    return ERR;
  for (body = 0; body < SEI_NPLANETS; body++) {
    const struct worker_segment *segment = &worker->segments[body];
    if (segment->ncoe != 0 && segment->ncoe != swed.pldat[body].ncoe)
      return ERR;
  }
  for (body = 0; body < SEI_NPLANETS; body++) {
    struct worker_segment *segment = &worker->segments[body];
    struct plan_data *planet = &swed.pldat[body];
    if (segment->ncoe != 0) {
      free(planet->segp);
      planet->segp = segment->coefficients;
      planet->tseg0 = segment->start;
      planet->tseg1 = segment->end;
      planet->neval = segment->neval;
      planet->teval = segment->evaluation_time;
      planet->iephe = segment->ephemeris;
      memcpy(planet->x, segment->position, sizeof(planet->x));
      /* Keep the source worker's last calculation flags. Swiss itself
       * invalidates this cache when a request asks for different flags. */
      planet->xflgs = segment->xflgs;
      segment->coefficients = NULL;
    }
  }
  return OK;
}

void xuanyu_swe_free_worker_files(struct worker_files *worker) {
  int body;
  for (body = 0; body < SEI_NPLANETS; body++)
    free(worker->segments[body].coefficients);
  free(worker);
}
