"""Shared display variants for the document catalog and task attachments."""

FILE_ICON_VARIANTS = {
    extension.upper(): variant
    for variant, extensions in {
        'word': 'doc docx docm dot dotx dotm odt',
        'excel': 'xls xlsx xlsm xlsb xlt xltx xltm csv tsv ods',
        'powerpoint': 'ppt pptx pptm pot potx pps ppsx ppsm odp',
        'pdf': 'pdf',
        'image': 'jpg jpeg png gif webp svg bmp tif tiff heic avif',
        'archive': 'zip rar 7z tar gz bz2 xz tgz',
        'audio': 'mp3 wav ogg flac m4a aac opus',
        'video': 'mp4 mov avi mkv webm m4v',
        'code': 'json xml html css js ts py sql yaml yml',
        'board': 'board excalidraw',
        'text': 'ancore txt rtf md log',
    }.items()
    for extension in extensions.split()
}


def file_icon_variant(extension):
    return FILE_ICON_VARIANTS.get(extension.lstrip('.').upper(), 'generic')
