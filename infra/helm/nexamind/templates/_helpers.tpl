{{/*
Expand the name of the chart.
*/}}
{{- define "nexamind.name" -}}
{{- default .Chart.Name .Values.nameOverride | trunc 63 | trimSuffix "-" }}
{{- end }}

{{/*
Create a default fully qualified app name.
*/}}
{{- define "nexamind.fullname" -}}
{{- if .Values.fullnameOverride }}
{{- .Values.fullnameOverride | trunc 63 | trimSuffix "-" }}
{{- else }}
{{- $name := default .Chart.Name .Values.nameOverride }}
{{- if contains $name .Release.Name }}
{{- .Release.Name | trunc 63 | trimSuffix "-" }}
{{- else }}
{{- printf "%s-%s" .Release.Name $name | trunc 63 | trimSuffix "-" }}
{{- end }}
{{- end }}
{{- end }}

{{/*
Create chart label
*/}}
{{- define "nexamind.chart" -}}
{{- printf "%s-%s" .Chart.Name .Chart.Version | replace "+" "_" | trunc 63 | trimSuffix "-" }}
{{- end }}

{{/*
Common labels
*/}}
{{- define "nexamind.labels" -}}
helm.sh/chart: {{ include "nexamind.chart" . }}
app.kubernetes.io/managed-by: {{ .Release.Service }}
app.kubernetes.io/instance: {{ .Release.Name }}
app.kubernetes.io/version: {{ .Chart.AppVersion | quote }}
{{- end }}

{{/*
Selector labels
*/}}
{{- define "nexamind.selectorLabels" -}}
app.kubernetes.io/name: {{ include "nexamind.name" . }}
app.kubernetes.io/instance: {{ .Release.Name }}
{{- end }}

{{/*
Namespace
*/}}
{{- define "nexamind.namespace" -}}
{{- .Values.namespace.name | default .Release.Namespace }}
{{- end }}

{{/*
Image tag — prefer explicit tag, fall back to appVersion
*/}}
{{- define "nexamind.imageTag" -}}
{{- .tag | default $.Chart.AppVersion }}
{{- end }}

{{/*
Secret name
*/}}
{{- define "nexamind.secretName" -}}
nexamind-secrets
{{- end }}

{{/*
Config map name
*/}}
{{- define "nexamind.configName" -}}
nexamind-config
{{- end }}
