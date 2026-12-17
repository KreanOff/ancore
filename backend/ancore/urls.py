from django.contrib import admin
from django.urls import path, include, re_path
from django.conf import settings
from django.conf.urls.static import static
from django.templatetags.static import static as static_url
from django.views.generic import RedirectView
from planner import urls as planner_urls
from documents import urls as documents_urls
from documents import workspace_urls as office_urls
from documents import suite_views
from spaces import urls as spaces_urls
from dashboard import filter_urls, pulpit_urls
from core import error_pages
from core.media import public_media
from core.frontend import page_api, navigation_api, shell_api
from core.health import readiness

handler400 = error_pages.bad_request
handler403 = error_pages.permission_denied
handler404 = error_pages.page_not_found
handler500 = error_pages.server_error

urlpatterns = [
    path('health/ready/', readiness, name='health-ready'),
    path('favicon.ico', RedirectView.as_view(
        url=static_url('img/marathon/favicon.svg'), http_method_names=['get', 'head'],
    )),
    path('api/v1/navigation/', navigation_api, name='react-navigation'),
    path('api/v1/shell/', shell_api, name='react-shell'),
    re_path(r'^workplaces/[-a-zA-Z0-9_]+/api/v1/navigation/$', navigation_api, name='workplace-react-navigation'),
    re_path(r'^workplaces/[-a-zA-Z0-9_]+/api/v1/shell/$', shell_api, name='workplace-react-shell'),
    path('api/v1/page/', page_api, name='react-page'),
    re_path(r'^workplaces/[-a-zA-Z0-9_]+/api/v1/page/$', page_api, name='workplace-react-page'),
    re_path(r'^workplaces/[-a-zA-Z0-9_]+/filters/', include((filter_urls.urlpatterns, 'workplace_filters'), namespace='workplace_filters')),
    path('filters/', include('dashboard.filter_urls')),
    re_path(r'^workplaces/[-a-zA-Z0-9_]+/dashboards/', include((pulpit_urls.urlpatterns, 'workplace_pulpits'), namespace='workplace_pulpits')),
    path('dashboards/', include('dashboard.pulpit_urls')),
    re_path(r'^workplaces/[-a-zA-Z0-9_]+/', include((spaces_urls.urlpatterns, 'workplace_spaces'), namespace='workplace_spaces')),
    path('', include('spaces.urls')),
    path('drive-office-service/<uuid:pk>/source/', suite_views.source, {'drive': True}, name='drive-office-service-source'),
    path('drive-office-service/<uuid:pk>/callback/', suite_views.callback, {'drive': True}, name='drive-office-service-callback'),
    path('office-service/<uuid:pk>/source/', suite_views.source, name='office-service-source'),
    path('office-service/<uuid:pk>/callback/', suite_views.callback, name='office-service-callback'),
    path('admin/', admin.site.urls),
    path('', include('dashboard.urls')),
    path('accounts/', include('accounts.urls')),
    re_path(r'^workplaces/[-a-zA-Z0-9_]+/calendar/', include((planner_urls.urlpatterns, 'workplace_planner'), namespace='workplace_planner')),
    re_path(r'^workplaces/[-a-zA-Z0-9_]+/documents/', include((documents_urls.urlpatterns, 'workplace_documents'), namespace='workplace_documents')),
    re_path(r'^workplaces/[-a-zA-Z0-9_]+/office/', include((office_urls.urlpatterns, 'workplace_office'), namespace='workplace_office')),
    path('workplaces/', include('workplaces.urls')),
    path('documents/', include('documents.urls')),
    path('office/', include('documents.workspace_urls')),
    path('calendar/', include('planner.urls')),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, view=public_media, document_root=settings.MEDIA_ROOT)
