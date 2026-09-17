from django.contrib import admin
from modeltranslation.admin import TranslationAdmin
from .models import Category, Article, EmergencyContact


@admin.register(Category)
class CategoryAdmin(TranslationAdmin):
    list_display = ('name', 'slug', 'icon', 'order', 'created_at')
    prepopulated_fields = {'slug': ('name',)}


@admin.register(Article)
class ArticleAdmin(TranslationAdmin):
    list_display = ('title', 'category', 'is_featured', 'is_published', 'views_count', 'created_at')
    list_filter = ('category', 'is_published', 'is_featured')
    search_fields = ('title', 'content')
    prepopulated_fields = {'slug': ('title',)}


@admin.register(EmergencyContact)
class EmergencyContactAdmin(TranslationAdmin):
    list_display = ('title', 'contact_type', 'phone_number', 'city')
    list_filter = ('contact_type', 'city')
    search_fields = ('title', 'phone_number')
