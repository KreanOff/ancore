import os
import sys

bind = f"0.0.0.0:{int(os.getenv('DJANGO_PORT', '8000'))}"
workers = int(os.getenv('WEB_WORKERS', '2'))
worker_class = 'gthread'
threads = int(os.getenv('WEB_THREADS', '4'))
timeout = 120
graceful_timeout = 120
accesslog = None  # Signed document URLs must not appear in access logs.
errorlog = '-'
capture_output = True
control_socket_disable = True  # Lifecycle management is handled by Docker Compose.
forwarded_allow_ips = '*'  # The backend port is reachable only inside Compose.


def post_worker_init(worker):
    # Storage uses this configuration too, but never loads Ancore's WSGI app.
    if 'ancore.wsgi' in sys.modules:
        from spaces.report_scheduler import start_report_scheduler
        worker.stop_report_scheduler = start_report_scheduler()


def worker_exit(server, worker):
    stop = getattr(worker, 'stop_report_scheduler', None)
    if stop is not None:
        stop()
