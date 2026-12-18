"""Development server with an automatically refreshed application frontend."""
from django.conf import settings
from django.contrib.staticfiles.management.commands.runserver import Command as StaticRunserver

from core.dev_frontend import FrontendBuilder, FrontendBuildError, FrontendBuildHandler


class Command(StaticRunserver):
    frontend_builder = None
    stop_report_scheduler = None

    def add_arguments(self, parser):
        super().add_arguments(parser)
        parser.add_argument(
            '--no-frontend-build', action='store_true',
            help='Wyłącz automatyczny build, np. przy osobnym pnpm dev.',
        )

    def inner_run(self, *args, **options):
        self.frontend_builder = None
        if settings.DEBUG and not options.get('no_frontend_build'):
            self.frontend_builder = FrontendBuilder(settings.BASE_DIR, self.stdout)
            try:
                self.frontend_builder.ensure_current()
            except FrontendBuildError as error:
                # Keep the server available to retry after the source is fixed.
                self.stderr.write(str(error))
        return super().inner_run(*args, **options)

    def on_bind(self, server_port):
        super().on_bind(server_port)
        from spaces.report_scheduler import start_report_scheduler
        self.stop_report_scheduler = start_report_scheduler()

    def run(self, **options):
        # The reloader exits on the main thread while inner_run serves in a daemon.
        try:
            return super().run(**options)
        finally:
            if self.stop_report_scheduler is not None:
                self.stop_report_scheduler()
                self.stop_report_scheduler = None

    def get_handler(self, *args, **options):
        handler = super().get_handler(*args, **options)
        if self.frontend_builder is not None:
            return FrontendBuildHandler(handler, self.frontend_builder, settings.STATIC_URL)
        return handler
