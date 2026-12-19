from django import template

from core.i18n import t

register = template.Library()
register.simple_tag(t)
register.filter('t', t)
