from django.contrib import admin
from .models import Service, TourDetail, TourDeparture, ListingDetail, ServiceMedia
admin.site.register([Service, TourDetail, TourDeparture, ListingDetail, ServiceMedia])
