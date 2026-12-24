from io import BytesIO

from PIL import Image, ImageOps, UnidentifiedImageError

from .localization import ApiError


MAX_AVATAR_BYTES = 3 * 1024 * 1024
MAX_AVATAR_PIXELS = 12_000_000


def normalize_avatar(data: bytearray) -> bytes:
    try:
        with Image.open(BytesIO(data), formats=["JPEG", "PNG", "WEBP"]) as source:
            if source.width * source.height > MAX_AVATAR_PIXELS:
                raise ApiError(413, "avatar_too_large")
            image = ImageOps.fit(ImageOps.exif_transpose(source).convert("RGB"), (256, 256))
            output = BytesIO()
            image.save(output, format="JPEG", quality=85)
            return output.getvalue()
    except Image.DecompressionBombError as error:
        raise ApiError(413, "avatar_too_large") from error
    except (UnidentifiedImageError, OSError, ValueError) as error:
        raise ApiError(422, "avatar_invalid") from error
