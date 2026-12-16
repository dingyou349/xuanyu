"""Launch the installed StarQue Python service from its selected project."""

import mimetypes, os, runpy, sys
from pathlib import Path
mimetypes.MimeTypes.read_windows_registry = lambda self, strict=True: None
project_arg, profile_arg = sys.argv[1:]
path_mode, diagnostic, swiss_mode = profile_arg.removeprefix('--horosa-reference-profile=').split(':')
os.environ['HOROSA_EPHE_PATH_FASTPATH'] = '1' if path_mode == 'Fast' else '0'
project = Path(project_arg.removeprefix('--horosa-reference-project=')).resolve(strict=True)
os.chdir(os.environ.get('XUANYU_MOUNT_PYTHON_STATE') or project)
launcher_path = str(Path(__file__).resolve().parent)
sys.path[:] = [item for item in sys.path if item not in ('', os.getcwd(), str(project), launcher_path)]
sys.path[0:0] = [str(project / item) for item in ('astropy', 'flatlib-ctrad2', 'vendor')]
if diagnostic == 'TraceWorkers':
    import json
    import threading
    import cherrypy

    if swiss_mode != 'KeepSwiss':
        raise ValueError('Worker tracing requires the original Swiss state.')

    fixture_log = None
    fixture_lock = threading.Lock()
    if os.environ.get('XUANYU_TRACE_FIXTURE_INPUTS') == '1':
        state = Path(os.environ['XUANYU_MOUNT_PYTHON_STATE']).resolve(strict=True)
        fixture_log = (state / 'worker-fixture-inputs.jsonl').open('w', encoding='utf-8')
        cherrypy.engine.subscribe('exit', fixture_log.close)

    def trace_worker():
        request = cherrypy.request
        if request.method == 'POST':
            route = request.script_name + request.path_info
            worker = threading.get_ident()
            with fixture_lock:
                print('HOROSA_REFERENCE_WORKER ' + json.dumps([worker, route]), flush=True)
                if fixture_log is not None and hasattr(request, 'json'):
                    record = [worker, route, request.json]
                    fixture_log.write(json.dumps(record, ensure_ascii=False, separators=(',', ':')) + '\n')
                    fixture_log.flush()

    # Observe the installed server's own dispatch. Do not override its pool
    # size, touch its ephemeris, or write request bodies to the access log.
    cherrypy.tools.horosa_trace_worker = cherrypy.Tool('before_finalize', trace_worker)
    cherrypy.config.update({'tools.horosa_trace_worker.on': True})
elif diagnostic != 'Off':
    import cherrypy
    from astrostudy import heliacal_window
    from flatlib.ephem import swe
    reset_swiss = swiss_mode == 'ResetSwiss'
    probe_label = diagnostic + ('+ResetSwiss' if reset_swiss else '')

    def before_chart():
        request = cherrypy.request
        if request.method == 'POST' and request.path_info == '/':
            if reset_swiss:
                swe.closeEphemerisFiles()
                swe.ensureEphePath()
            if diagnostic == 'ClearPhasis':
                heliacal_window.clear_cache()
            request.horosa_probe_searches = 0

    search = heliacal_window._search

    def counted_search(*args, **kwargs):
        request = cherrypy.request
        if hasattr(request, 'horosa_probe_searches'):
            request.horosa_probe_searches += 1
        return search(*args, **kwargs)

    def after_chart():
        count = getattr(cherrypy.request, 'horosa_probe_searches', None)
        if count is not None:
            cherrypy.response.headers['X-Horosa-Reference-Phasis'] = f'{probe_label}:{count}'

    heliacal_window._search = counted_search
    cherrypy.tools.horosa_chart_order_start = cherrypy.Tool('before_handler', before_chart, priority=13)
    cherrypy.tools.horosa_chart_order_finish = cherrypy.Tool('before_finalize', after_chart)
    configure = cherrypy.config.update

    def single_worker(config):
        if isinstance(config, dict) and 'server.thread_pool' in config:
            config = {**config, 'server.thread_pool': 1, 'server.thread_pool_max': 1,
                      'tools.horosa_chart_order_start.on': True, 'tools.horosa_chart_order_finish.on': True}
        return configure(config)

    cherrypy.config.update = single_worker
runpy.run_path(str(project / 'astropy/websrv/webchartsrv.py'), run_name='__main__')
