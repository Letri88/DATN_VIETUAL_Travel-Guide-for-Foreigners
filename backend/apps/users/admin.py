from django.contrib import admin
from django.contrib.auth.admin import UserAdmin
from .models import User, ForeignerProfile, ProviderProfile, ProviderServiceCategory


@admin.register(User)
class CustomUserAdmin(UserAdmin):
    fieldsets = UserAdmin.fieldsets + (
        ('Phân quyền & Vai trò', {
            'fields': ('role', 'preferred_language', 'country_of_origin', 'avatar', 'bio'),
        }),
    )
    list_display = ('username', 'email', 'role', 'country_of_origin', 'preferred_language', 'is_staff', 'is_active')
    list_filter = ('role', 'is_staff', 'is_active', 'preferred_language')
    search_fields = ('username', 'email')


@admin.register(ForeignerProfile)
class ForeignerProfileAdmin(admin.ModelAdmin):
    list_display = ('user', 'full_name', 'nationality', 'visa_expiry_date')
    search_fields = ('full_name', 'nationality', 'user__username', 'user__email')
    list_filter = ('nationality',)


class ProviderServiceCategoryInline(admin.TabularInline):
    model = ProviderServiceCategory
    extra = 1

@admin.register(ProviderProfile)
class ProviderProfileAdmin(admin.ModelAdmin):
    list_display = ('business_name', 'user')
    search_fields = ('business_name', 'user__username', 'user__email')
    inlines = [ProviderServiceCategoryInline]

@admin.register(ProviderServiceCategory)
class ProviderServiceCategoryAdmin(admin.ModelAdmin):
    list_display = ('provider', 'category', 'status', 'requested_at')
    list_filter = ('category', 'status')
    search_fields = ('provider__business_name',)
