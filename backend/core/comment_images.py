"""Private storage and presentation shared by Space task attachments."""
from pathlib import Path

from core.file_icons import file_icon_variant
from core.file_storage import private_storage
from core.upload_validation import COMMENT_IMAGE_EXTENSIONS


def comment_image_storage():
    return private_storage()


class AttachmentPresentation:
    @property
    def icon_variant(self):
        return file_icon_variant(Path(self.filename).suffix)

    def is_image(self):
        return Path(self.filename).suffix.lower() in COMMENT_IMAGE_EXTENSIONS

    def get_type_class(self):
        extension = Path(self.filename).suffix.lower()
        if self.is_image():
            return 'image'
        if extension == '.pdf':
            return 'pdf'
        if extension in {'.zip', '.rar', '.7z', '.tar', '.gz'}:
            return 'archive'
        if extension in {'.doc', '.docx', '.xls', '.xlsx', '.txt', '.csv', '.rtf'}:
            return 'document'
        return 'default'

    def get_formatted_size(self):
        size = float(self.file_size)
        if not size:
            return '0 B'
        for unit in ('B', 'KB', 'MB', 'GB'):
            if size < 1024 or unit == 'GB':
                return f'{size:.1f} {unit}'
            size /= 1024
