"""Native settings pages display a slice without truncating the access editor draft."""
from django import template

from workplaces.directory import member_directory

register = template.Library()


@register.simple_tag
def settings_member_page(request, members):
    return member_directory(request, members)
