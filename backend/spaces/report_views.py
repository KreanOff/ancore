"""Write operations for personal reports within a visible Space."""
import json

from django import forms
from django.contrib.auth.decorators import login_required
from django.core.exceptions import ValidationError
from django.db import transaction
from django.http import JsonResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.views.decorators.http import require_POST

from core.i18n import lazy_t, t
from core.api import api_error
from .models import SpaceReport
from .report_catalog import metric_choices
from .report_periods import prune_snapshots
from .report_snapshots import capture_report
from .report_statistics import statistic_choices
from .services import visible_spaces


class ReportForm(forms.Form):
    name = forms.CharField(max_length=120, error_messages={
        'required': lazy_t('Podaj nazwę raportu.'), 'max_length': lazy_t('Nazwa raportu może mieć do 120 znaków.'),
    })
    metrics = forms.MultipleChoiceField(required=False, error_messages={
        'invalid_choice': lazy_t('Wybierz statystyki z listy.'),
    })
    statistics = forms.CharField(required=False)
    collection_period = forms.ChoiceField(choices=SpaceReport.Period.choices, required=False, error_messages={
        'invalid_choice': lazy_t('Wybierz okres zbierania danych z listy.'),
    })
    retention_count = forms.IntegerField(required=False, min_value=0, max_value=1000, error_messages={
        'invalid': lazy_t('Podaj liczbę pomiarów do zachowania.'),
        'min_value': lazy_t('Podaj liczbę od 1 do 1000 lub wybierz brak limitu.'),
        'max_value': lazy_t('Podaj liczbę od 1 do 1000 lub wybierz brak limitu.'),
    })

    def __init__(self, request, space):
        super().__init__(request.POST)
        self.request, self.space = request, space
        self.fields['metrics'].choices = metric_choices()

    def clean_name(self):
        name = self.cleaned_data['name']
        if not name.isprintable():
            raise ValidationError(t('Nazwa raportu zawiera niedozwolone znaki.'))
        return name

    def clean_metrics(self):
        metrics = self.cleaned_data['metrics']
        if len(set(metrics)) != len(metrics):
            raise ValidationError(t('Wybierz każdą statystykę tylko raz.'))
        return metrics

    def clean_retention_count(self):
        values = self.data.getlist('retention_count')
        if values and (len(values) != 1 or not values[0].isdecimal()):
            raise ValidationError(t('Podaj jedną liczbę od 1 do 1000 lub wybierz brak limitu.'))
        return self.cleaned_data['retention_count']

    def clean_collection_period(self):
        values = self.data.getlist('collection_period')
        if values and (len(values) != 1 or not values[0]):
            raise ValidationError(t('Wybierz jeden okres zbierania danych.'))
        return self.cleaned_data['collection_period']

    def clean_statistics(self):
        try:
            rows = json.loads(self.cleaned_data['statistics'] or '[]')
        except (ValueError, RecursionError):
            raise ValidationError(t('Nieprawidłowe dane własnych statystyk.'))
        if not isinstance(rows, list):
            raise ValidationError(t('Prześlij listę własnych statystyk.'))
        if len(rows) > 20:
            raise ValidationError(t('Dodaj maksymalnie 20 własnych statystyk.'))
        if not rows:
            return rows
        allowed = {
            (field['value'], option['value'])
            for field in statistic_choices(self.request, self.space) for option in field['options']
        }
        selected = self.cleaned_data.get('metrics', [])
        labels = {label.casefold() for key, label in self.fields['metrics'].choices if key in selected}
        for row in rows:
            if (not isinstance(row, dict) or set(row) != {'label', 'field', 'value'}
                    or not all(isinstance(value, str) for value in row.values())
                    or (row['field'], row['value']) not in allowed):
                raise ValidationError(t('Wybierz dostępne pole i wartość dla każdej statystyki.'))
            label = row['label'].strip()
            if not label or len(label) > 80:
                raise ValidationError(t('Podaj nazwę każdej statystyki o długości do 80 znaków.'))
            if not label.isprintable():
                raise ValidationError(t('Nazwa statystyki zawiera niedozwolone znaki.'))
            if label.casefold() in labels:
                raise ValidationError(t('Nadaj każdej statystyce inną nazwę.'))
            labels.add(label.casefold())
            row['label'] = label
        return rows

    def clean(self):
        data = super().clean()
        if not self.errors and not data['metrics'] and not data['statistics']:
            raise ValidationError(t('Wybierz przynajmniej jedną statystykę lub dodaj własną.'))
        return data


@login_required
@require_POST
@transaction.atomic
def save_report(request, pk, report_pk=None):
    space = get_object_or_404(visible_spaces(request), slug=pk)
    if report_pk is None:
        report = SpaceReport(space=space, created_by=request.user)
    else:
        report = get_object_or_404(space.saved_reports.select_for_update(), pk=report_pk, created_by=request.user)
    form = ReportForm(request, space)
    if not form.is_valid():
        return api_error(next(iter(form.errors.values()))[0], 400)
    changed = (report.pk is None or report.metrics != form.cleaned_data['metrics']
               or report.statistics != form.cleaned_data['statistics'])
    period = form.cleaned_data['collection_period']
    if period and report.collection_period != period:
        report.collection_period = period
        report.period_anchor = timezone.localdate()
        changed = True
    report.name = form.cleaned_data['name']
    report.metrics = form.cleaned_data['metrics']
    report.statistics = form.cleaned_data['statistics']
    limit = form.cleaned_data['retention_count']
    reduced = limit and (not report.retention_count or limit < report.retention_count)
    if limit is not None:
        report.retention_count = limit
    report.save()
    captured = changed and capture_report(report.pk, replace=True)
    if reduced and not captured:
        prune_snapshots(report)
    return JsonResponse({'saved': True, 'id': report.pk})


@login_required
@require_POST
@transaction.atomic
def delete_report(request, pk, report_pk):
    space = get_object_or_404(visible_spaces(request), slug=pk)
    report = get_object_or_404(space.saved_reports.select_for_update(), pk=report_pk, created_by=request.user)
    report.delete()
    return JsonResponse({'deleted': True, 'id': report_pk})
