import base64
import binascii
import codecs
import mimetypes
import os

from core.i18n import t, lazy_t
from django.conf import settings
from django.core.exceptions import ValidationError
from django.http import FileResponse
from django.template.defaultfilters import filesizeformat


MB = 1024 * 1024
DEFAULT_IMAGE_MAX_SIZE = 5 * MB
DEFAULT_ATTACHMENT_MAX_SIZE = 10 * MB

IMAGE_CONTENT_TYPES = {
    'image/jpeg': 'jpg',
    'image/jpg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
}
IMAGE_EXTENSIONS = {
    '.jpg': 'jpg',
    '.jpeg': 'jpg',
    '.png': 'png',
    '.webp': 'webp',
}
ATTACHMENT_ALLOWED_EXTENSIONS = {
    '.csv',
    '.doc',
    '.docx',
    '.gif',
    '.gz',
    '.jpg',
    '.jpeg',
    '.pdf',
    '.ppt',
    '.pptx',
    '.png',
    '.rar',
    '.rtf',
    '.tar',
    '.txt',
    '.webp',
    '.xls',
    '.xlsx',
    '.zip',
    '.7z',
}


def _read_start(uploaded_file, length=4096):
    position = None
    try:
        position = uploaded_file.tell()
    except (AttributeError, OSError):
        pass

    try:
        uploaded_file.seek(0)
    except (AttributeError, OSError):
        pass

    data = uploaded_file.read(length)

    if position is not None:
        try:
            uploaded_file.seek(position)
        except (AttributeError, OSError):
            pass
    else:
        try:
            uploaded_file.seek(0)
        except (AttributeError, OSError):
            pass

    return data or b''


def _extension(filename):
    return os.path.splitext(filename or '')[1].lower()


def _detect_image_extension(data):
    if data.startswith(b'\xff\xd8\xff'):
        return 'jpg'
    if data.startswith(b'\x89PNG\r\n\x1a\n'):
        return 'png'
    if data.startswith((b'GIF87a', b'GIF89a')):
        return 'gif'
    if len(data) >= 12 and data[:4] == b'RIFF' and data[8:12] == b'WEBP':
        return 'webp'
    return ''


def _looks_like_text(data, *, truncated=False):
    encoding = 'utf-16' if data.startswith((codecs.BOM_UTF16_LE, codecs.BOM_UTF16_BE)) else 'utf-8'
    try:
        # A bounded sample may end inside a UTF-8 character or UTF-16 surrogate pair.
        text = codecs.getincrementaldecoder(encoding)().decode(data, final=not truncated)
    except UnicodeDecodeError:
        return False
    return '\x00' not in text


def _looks_like_tar(data):
    return len(data) > 262 and data[257:262] == b'ustar'


def _validate_attachment_signature(extension, data, *, truncated=False):
    if extension in {'.jpg', '.jpeg'}:
        return _detect_image_extension(data) == 'jpg'
    if extension == '.png':
        return _detect_image_extension(data) == 'png'
    if extension == '.gif':
        return _detect_image_extension(data) == 'gif'
    if extension == '.webp':
        return _detect_image_extension(data) == 'webp'
    if extension == '.pdf':
        return data.startswith(b'%PDF-')
    if extension in {'.txt', '.csv'}:
        return _looks_like_text(data, truncated=truncated)
    if extension == '.rtf':
        return data.startswith(b'{\\rtf')
    if extension in {'.doc', '.xls', '.ppt'}:
        return data.startswith(b'\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1')
    if extension in {'.docx', '.xlsx', '.pptx', '.zip'}:
        return data.startswith((b'PK\x03\x04', b'PK\x05\x06', b'PK\x07\x08'))
    if extension == '.rar':
        return data.startswith(b'Rar!\x1a\x07')
    if extension == '.7z':
        return data.startswith(b"7z\xbc\xaf'\x1c")
    if extension == '.gz':
        return data.startswith(b'\x1f\x8b')
    if extension == '.tar':
        return _looks_like_tar(data)
    return False


def validate_image_bytes(content, content_type, max_size=DEFAULT_IMAGE_MAX_SIZE):
    if len(content) > max_size:
        raise ValidationError(t('Zdjęcie może mieć maksymalnie 5 MB.'))

    declared_extension = IMAGE_CONTENT_TYPES.get((content_type or '').lower())
    if declared_extension is None:
        raise ValidationError(t('Wybierz plik obrazu.'))

    detected_extension = _detect_image_extension(content[:32])
    if detected_extension != declared_extension:
        raise ValidationError(t('Plik obrazu ma nieprawidłową zawartość.'))

    return detected_extension


def validate_image_crop(crop_data, max_size=DEFAULT_IMAGE_MAX_SIZE, error_message=lazy_t('Nie udało się odczytać przyciętego zdjęcia.')):
    crop_data = (crop_data or '').strip()
    if not crop_data:
        return None
    header, separator, encoded = crop_data.partition(',')
    if not separator or not header.startswith('data:') or not header.endswith(';base64'):
        raise ValidationError(error_message)
    # Bound the encoded input before allocating the decoded image.
    if len(encoded) > ((max_size + 2) // 3) * 4:
        raise ValidationError(t('Zdjęcie może mieć maksymalnie 5 MB.'))
    try:
        content = base64.b64decode(encoded, validate=True)
    except (binascii.Error, ValueError):
        raise ValidationError(error_message)
    extension = validate_image_bytes(content, header[5:-7].lower(), max_size)
    return {'content': content, 'extension': extension}


def validate_image_upload(uploaded_file, max_size=DEFAULT_IMAGE_MAX_SIZE):
    if not uploaded_file:
        return uploaded_file

    if uploaded_file.size > max_size:
        raise ValidationError(t('Zdjęcie może mieć maksymalnie 5 MB.'))

    expected_extension = IMAGE_EXTENSIONS.get(_extension(uploaded_file.name))
    if expected_extension is None:
        raise ValidationError(t('Wybierz plik obrazu.'))

    detected_extension = _detect_image_extension(_read_start(uploaded_file, 32))
    if detected_extension != expected_extension:
        raise ValidationError(t('Plik obrazu ma nieprawidłową zawartość.'))

    return uploaded_file


def attachment_max_size():
    return getattr(settings, 'MAX_ATTACHMENT_SIZE', DEFAULT_ATTACHMENT_MAX_SIZE)


def validate_attachment_upload(uploaded_file):
    max_size = attachment_max_size()
    extension = _extension(getattr(uploaded_file, 'name', ''))

    if extension not in ATTACHMENT_ALLOWED_EXTENSIONS:
        raise ValidationError(t('Ten typ załącznika nie jest dozwolony.'))

    if uploaded_file.size <= 0:
        raise ValidationError(t('Załącznik nie może być pusty.'))
    if uploaded_file.size > max_size:
        limit = f'{max_size // MB} MB' if max_size % MB == 0 else filesizeformat(max_size)
        raise ValidationError(t('Załącznik może mieć maksymalnie {limit}.', limit=limit))

    sample = _read_start(uploaded_file, 4096)
    if not _validate_attachment_signature(extension, sample, truncated=uploaded_file.size > len(sample)):
        raise ValidationError(t('Załącznik ma nieprawidłową zawartość.'))

    return uploaded_file


COMMENT_IMAGE_EXTENSIONS = {'.jpg', '.jpeg', '.png', '.gif', '.webp'}
MAX_COMMENT_ATTACHMENTS = 10


def validate_comment_attachments(files):
    if len(files) > MAX_COMMENT_ATTACHMENTS:
        raise ValidationError(t('Dodaj maksymalnie {count} plików do jednej wiadomości.', count=MAX_COMMENT_ATTACHMENTS))
    for uploaded in files:
        validate_attachment_upload(uploaded)


def attachment_download_response(attachment, *, inline=False):
    content_type, _encoding = mimetypes.guess_type(attachment.filename)
    response = FileResponse(
        attachment.file.open('rb'),
        as_attachment=not inline,
        filename=attachment.filename,
        content_type=content_type or 'application/octet-stream',
    )
    response['X-Content-Type-Options'] = 'nosniff'
    response['Cache-Control'] = 'private, no-store'
    return response
