import logging
from django.utils import translation
from django.conf import settings
from rest_framework_simplejwt.authentication import JWTAuthentication

logger = logging.getLogger(__name__)

LANG_MAP = {
    'zh': 'zh-hans',
    'zh-cn': 'zh-hans',
    'zh-hans': 'zh-hans',
    'vi': 'vi',
    'en': 'en',
    'ko': 'ko',
    'ja': 'ja',
    'ru': 'ru',
    'russia': 'ru',
}

SUPPORTED_LANGUAGES = {'vi', 'en', 'zh-hans', 'ko', 'ja', 'ru'}


class UserPreferredLanguageMiddleware:
    """
    Custom i18n middleware for VietMate:
    1. Authenticated user: Read 'preferred_language' from JWT user.
    2. Unauthenticated user: Read from '?lang=' query param, then 'Accept-Language' header.
    3. Fallback: English ('en').
    4. Automatically maps 'zh' to 'zh-hans' for Django gettext catalogs.
    5. Activates translation during request lifecycle and deactivates in finally.
    """

    def __init__(self, get_response):
        self.get_response = get_response
        self.jwt_authenticator = JWTAuthentication()

    def __call__(self, request):
        user = getattr(request, 'user', None)

        # In DRF, standard AuthenticationMiddleware sets AnonymousUser if using Bearer JWT.
        # Authenticate via SimpleJWT if Authorization header is present:
        if (not user or not user.is_authenticated) and 'HTTP_AUTHORIZATION' in request.META:
            try:
                auth_res = self.jwt_authenticator.authenticate(request)
                if auth_res is not None:
                    user, _ = auth_res
                    request.user = user
            except Exception:
                pass

        lang = None

        # 1. Authenticated user preferred_language
        if user and user.is_authenticated:
            pref = getattr(user, 'preferred_language', None)
            if pref:
                mapped = LANG_MAP.get(str(pref).lower().strip(), str(pref).lower().strip())
                if mapped in SUPPORTED_LANGUAGES:
                    lang = mapped

        # 2. Query parameter ?lang=
        if not lang:
            query_lang = request.GET.get('lang')
            if query_lang:
                mapped = LANG_MAP.get(query_lang.lower().strip(), query_lang.lower().strip())
                if mapped in SUPPORTED_LANGUAGES:
                    lang = mapped

        # 3. Accept-Language header
        if not lang:
            accept_lang = request.META.get('HTTP_ACCEPT_LANGUAGE')
            if accept_lang:
                for part in accept_lang.split(','):
                    candidate = part.split(';')[0].strip().lower()
                    mapped = LANG_MAP.get(candidate, candidate)
                    if mapped in SUPPORTED_LANGUAGES:
                        lang = mapped
                        break

        # 4. Fallback to settings.LANGUAGE_CODE ('en')
        if not lang:
            fallback = getattr(settings, 'LANGUAGE_CODE', 'en')
            lang = LANG_MAP.get(fallback.lower().strip(), 'en')

        translation.activate(lang)
        request.LANGUAGE_CODE = lang

        try:
            response = self.get_response(request)
            if response is not None:
                if hasattr(response, '__setitem__'):
                    response['Content-Language'] = lang
            return response
        finally:
            translation.deactivate()
