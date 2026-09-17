from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import AllowAny
from django.conf import settings


class HealthCheckView(APIView):
    """
    Endpoint kiểm tra trạng thái hoạt động của Backend API.
    """
    permission_classes = [AllowAny]

    def get(self, request):
        return Response({
            "status": "healthy",
            "service": "Vietual API",
            "version": "1.0.0",
            "languages_supported": [lang[0] for lang in settings.LANGUAGES]
        })
