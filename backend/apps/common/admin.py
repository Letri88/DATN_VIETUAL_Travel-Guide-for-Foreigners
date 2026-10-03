from django.contrib import admin
from .models import Category, Region, CommissionConfig
admin.site.register([Category, Region, CommissionConfig])
