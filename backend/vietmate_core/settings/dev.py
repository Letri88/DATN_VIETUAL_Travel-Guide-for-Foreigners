from .base import *

DEBUG = True

# Thêm debug toolbar nếu cần
# INSTALLED_APPS += ['debug_toolbar']
# MIDDLEWARE += ['debug_toolbar.middleware.DebugToolbarMiddleware']
# INTERNAL_IPS = ['127.0.0.1']

# Cho phép tất cả origins khi phát triển cục bộ nếu cần thiết
CORS_ALLOW_ALL_ORIGINS = True
