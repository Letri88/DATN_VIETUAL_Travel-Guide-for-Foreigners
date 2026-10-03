from django.contrib import admin
from .models import Booking, ContactRequest, Review, Complaint, Notification
admin.site.register([Booking, ContactRequest, Review, Complaint, Notification])
