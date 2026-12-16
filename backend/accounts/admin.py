from django.contrib import admin
from django.contrib.auth.admin import UserAdmin
from .models import RegistrationSettings, User


@admin.register(RegistrationSettings)
class RegistrationSettingsAdmin(admin.ModelAdmin):
    list_display = ('__str__', 'enabled')

    def save_model(self, request, obj, form, change):
        # A concurrent terminal command may have disabled the site since the read.
        obj.save(update_fields=['enabled'])

    def has_add_permission(self, request):
        return False

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(User)
class CustomUserAdmin(UserAdmin):
    fieldsets = (
        UserAdmin.fieldsets[0],
        ('Personal info', {'fields': ('first_name', 'middle_name', 'last_name', 'email')}),
        *UserAdmin.fieldsets[2:],
        ('Profil', {'fields': ('profile_photo', 'phone_number', 'job_title', 'bio', 'presence_status', 'last_seen_at')}),
    )
    list_display = ('email', 'username', 'first_name', 'middle_name', 'last_name', 'job_title', 'presence_status', 'last_seen_at', 'is_staff', 'is_active')
    list_filter = UserAdmin.list_filter + ('presence_status',)
    search_fields = ('username', 'first_name', 'middle_name', 'last_name', 'email')
