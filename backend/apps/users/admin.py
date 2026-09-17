from django.contrib import admin
from django.contrib.auth.admin import UserAdmin
from .models import User


@admin.register(User)
class CustomUserAdmin(UserAdmin):
    fieldsets = UserAdmin.fieldsets + (
        ('Thông tin quốc tế & bổ sung', {
            'fields': ('preferred_language', 'country_of_origin', 'avatar', 'bio'),
        }),
    )
    list_display = ('username', 'email', 'country_of_origin', 'preferred_language', 'is_staff')
