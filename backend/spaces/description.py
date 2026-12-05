import re
from html.parser import HTMLParser

from django.utils.html import escape, linebreaks
from django.utils.safestring import mark_safe


DESCRIPTION_TAGS = {'b', 'br', 'div', 'em', 'i', 'li', 'ol', 'p', 'strong', 'ul'}


class DescriptionParser(HTMLParser):
    """Keep the original editor's formatting tags without attributes."""

    def __init__(self):
        super().__init__()
        self.parts = []
        self.open_tags = []

    def handle_starttag(self, tag, attrs):
        if tag in DESCRIPTION_TAGS:
            self.parts.append(f'<{tag}>')
            if tag != 'br':
                self.open_tags.append(tag)

    def handle_endtag(self, tag):
        if self.open_tags and self.open_tags[-1] == tag:
            self.open_tags.pop()
            self.parts.append(f'</{tag}>')

    def handle_data(self, data):
        self.parts.append(escape(data))

    def result(self):
        return ''.join([*self.parts, *(f'</{tag}>' for tag in reversed(self.open_tags))])


def task_description_html(value):
    if not value.strip():
        return ''
    if not re.search(r'</?[a-z]', value, re.IGNORECASE | re.ASCII):
        return mark_safe(linebreaks(value, autoescape=True))
    parser = DescriptionParser()
    parser.feed(value)
    parser.close()
    return mark_safe(parser.result())
