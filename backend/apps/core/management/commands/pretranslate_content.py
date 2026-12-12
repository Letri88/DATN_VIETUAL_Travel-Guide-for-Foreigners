from django.core.management.base import BaseCommand

from apps.core.services.translator import translate_texts_batch
from apps.handbook.models import Article, Category, EmergencyContact, FoodSpot
from apps.services.models import Service, ServiceStatus
from apps.videos.models import ProviderVideo


def _split_paragraphs(text: str):
    if not isinstance(text, str) or not text.strip():
        return []
    return [line.strip() for line in text.splitlines() if line.strip()]


class Command(BaseCommand):
    help = "Dịch sẵn toàn bộ nội dung bài đăng Dịch vụ, Cẩm nang, Ẩm thực, Video & SOS vào bảng TranslationEntry."

    def add_arguments(self, parser):
        parser.add_argument(
            '--langs',
            nargs='+',
            default=['en', 'ja', 'ko', 'ru', 'zh'],
            help='Danh sách ngôn ngữ đích (mặc định: en ja ko ru zh)',
        )

    def handle(self, *args, **options):
        langs = options['langs']
        self.stdout.write(self.style.NOTICE(f"Bắt đầu dịch sẵn nội dung sang: {', '.join(langs)}"))

        # 1. Thu thập nội dung Dịch vụ
        service_bundles = []
        services = Service.objects.filter(status=ServiceStatus.PUBLISHED).select_related(
            'region', 'provider', 'tour_detail', 'listing_detail'
        )
        for svc in services:
            texts = [svc.title, *_split_paragraphs(svc.description)]
            preserve = [svc.region.name if svc.region else '', svc.provider.business_name if svc.provider else '']
            td = getattr(svc, 'tour_detail', None)
            if td:
                texts.extend([
                    td.tour_category or '',
                    td.duration_display or '',
                    td.refund_policy or '',
                    td.meeting_point_address or '',
                ])
                if isinstance(td.itinerary, list):
                    for step in td.itinerary:
                        if isinstance(step, dict):
                            texts.extend([
                                step.get('title') or '',
                                step.get('desc') or step.get('description') or step.get('content') or '',
                                step.get('location_name') or '',
                            ])
            ld = getattr(svc, 'listing_detail', None)
            if ld and isinstance(ld.extra_attributes, dict):
                for val in ld.extra_attributes.values():
                    if isinstance(val, str):
                        texts.extend(_split_paragraphs(val))
                    elif isinstance(val, list):
                        texts.extend([x for x in val if isinstance(x, str)])
            clean = [t for t in texts if isinstance(t, str) and t.strip()]
            if clean:
                service_bundles.append((clean, [p for p in preserve if p]))

        # 2. Thu thập nội dung Cẩm nang (Danh mục + Bài viết)
        handbook_texts = []
        for cat in Category.objects.all():
            handbook_texts.extend([cat.name or '', cat.description or ''])
        for art in Article.objects.filter(is_published=True):
            handbook_texts.extend([
                art.title or '',
                art.summary or '',
                *_split_paragraphs(art.content or ''),
            ])
        handbook_texts = [t for t in handbook_texts if t.strip()]

        # 3. Thu thập Ẩm thực, Video & SOS
        community_texts = []
        for spot in FoodSpot.objects.all():
            community_texts.extend([spot.specialty_dish or '', spot.description or ''])
        for vid in ProviderVideo.objects.all():
            community_texts.extend([vid.title or '', vid.caption or ''])
        for em in EmergencyContact.objects.all():
            community_texts.extend([em.title or '', em.description or '', em.address or ''])
        community_texts = [t for t in community_texts if t.strip()]

        for lang in langs:
            self.stdout.write(f"  -> Ngôn ngữ [{lang}]: {len(service_bundles)} dịch vụ, {len(handbook_texts)} đoạn cẩm nang, {len(community_texts)} mục cộng đồng...")
            for texts, preserve in service_bundles:
                translate_texts_batch(texts, lang, preserve_terms=preserve, max_items=500)
            for i in range(0, len(handbook_texts), 100):
                translate_texts_batch(handbook_texts[i : i + 100], lang, max_items=100)
            for i in range(0, len(community_texts), 100):
                translate_texts_batch(community_texts[i : i + 100], lang, max_items=100)

        self.stdout.write(self.style.SUCCESS("Hoàn tất dịch sẵn toàn bộ nội dung!"))
