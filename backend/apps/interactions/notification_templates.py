"""
Templates for notification messages across 6 languages.
All templates use gettext_lazy / gettext to support dynamic runtime rendering
based on user.preferred_language or specified target locale.
"""
from django.utils import translation
from django.utils.translation import gettext_lazy as _, gettext
import logging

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

NOTIFICATION_TEMPLATES = {
    'TOUR_REMINDER': _("Reminder: Your tour '{tour_name}' is scheduled to depart on {departure_date}. Please be ready!"),
    'VISA_REMINDER': _("Reminder: Your visa will expire on {expiry_date}. Please prepare for renewal or departure."),
    'LEASE_REMINDER': _("Reminder: Your rental lease contract is expiring on {expiry_date}. Please contact your landlord."),
    'BOOKING_CONFIRMED': _("Your booking #{booking_id} for '{tour_name}' has been confirmed."),
    'BOOKING_CANCELLED': _("Your booking #{booking_id} for '{tour_name}' has been cancelled."),
    'ACCOUNT_ACTIVATED': _("Welcome to VietMate! Your account has been successfully activated."),
}


def render_notification(template_key: str, context: dict = None, lang: str = None) -> str:
    """
    Renders a notification template in the requested language.
    If lang is None, uses the currently active translation context.
    """
    context = context or {}
    prev_lang = None

    if lang:
        target_lang = LANG_MAP.get(lang.lower().strip(), lang.lower().strip())
        prev_lang = translation.get_language()
        translation.activate(target_lang)

    try:
        template_str = NOTIFICATION_TEMPLATES.get(template_key)
        if not template_str:
            logger.warning(f"Notification template '{template_key}' not found.")
            return template_key

        translated_format = str(gettext(template_str))
        try:
            return translated_format.format(**context)
        except KeyError as e:
            logger.warning(f"Missing placeholder key {e} for template '{template_key}'.")
            return translated_format
    finally:
        if lang and prev_lang:
            translation.activate(prev_lang)
