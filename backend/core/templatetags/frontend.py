import json

from django import template
from django.conf import settings
from django.core.exceptions import ImproperlyConfigured
from django.templatetags.static import static
from django.utils.html import format_html
from django.utils.translation import get_language

register = template.Library()


@register.filter
def file_name_parts(name):
    """Keep the original spelling, including the final dot of a file without an extension."""
    stem, dot, extension = name.rpartition('.')
    return (stem, dot + extension) if stem and extension else (name, '')


@register.simple_tag
def versioned_css(name):
    from core.shell import stylesheet_url
    return stylesheet_url(name)


@register.simple_tag(takes_context=True)
def application_screen_styles(context):
    from core.shell import page_styles
    page = context.get('frontend_bootstrap') or {}
    return page_styles(page.get('type') or context.get('screen_style_kind'))


@register.simple_tag(takes_context=True)
def global_panels_bootstrap(context):
    from django.urls import reverse
    from core.frontend import api_url
    request = context.get('request')
    if not request or not request.user.is_authenticated or context.get('disable_react_shell'):
        return None
    from core.shell import shell_payload, messages_payload
    return {
        'user_id': str(request.user.pk), 'api_url': api_url(request),
        'search_url': reverse('global_search'), 'notifications_url': reverse('notifications'),
        'action_url': reverse('notification_action'),
        'shell': shell_payload(request, context.flatten()), 'messages': messages_payload(request),
    }


@register.simple_tag
def react_bundle():
    try:
        manifest = json.loads((settings.BASE_DIR / 'static/frontend/manifest.json').read_text())
        entry = manifest['main']
        if get_language() == 'en':
            return format_html(
                '<script type="module" src="{}"></script><script type="module" src="{}"></script>',
                static(f"frontend/{manifest['english']}"), static(f'frontend/{entry}'),
            )
    except (OSError, ValueError, KeyError) as error:
        raise ImproperlyConfigured('Build frontend/app with pnpm install --frozen-lockfile && pnpm build before starting Ancore.') from error
    return format_html('<script type="module" src="{}"></script>', static(f'frontend/{entry}'))


@register.inclusion_tag('core/includes/today_sidebar.html', takes_context=True)
def default_today_sidebar(context):
    from planner.sidebar import sidebar_template_context, sidebar_url

    request = context.get('request')
    if not request or not request.user.is_authenticated or context.get('disable_react_shell') or not sidebar_url(request, context.get('sidebar_mode', 'workspace')):
        return {}
    return sidebar_template_context(request)
