from modeltranslation.translator import register, TranslationOptions
from .models import Category, Article, EmergencyContact


@register(Category)
class CategoryTranslationOptions(TranslationOptions):
    fields = ('name', 'description')


@register(Article)
class ArticleTranslationOptions(TranslationOptions):
    fields = ('title', 'summary', 'content')


@register(EmergencyContact)
class EmergencyContactTranslationOptions(TranslationOptions):
    fields = ('title', 'description')
