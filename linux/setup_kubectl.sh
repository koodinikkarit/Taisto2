#!/bin/sh
set -eu

: "${CLUSTER_CA_CERTIFICATE:?Kubernetes CA certificate is required}"
: "${CLUSTER_TOKEN:?Kubernetes deployment token is required}"
case "${CLUSTER_IP:-}" in
	https://?*) ;;
	*) printf '%s\n' 'Kubernetes API must use https://' >&2; exit 1 ;;
esac

umask 077
cluster_ca_file=$(mktemp)
trap 'rm -f -- "$cluster_ca_file"' EXIT
printf '%s\n' "$CLUSTER_CA_CERTIFICATE" > "$cluster_ca_file"
kubectl config set-cluster cluster --server="$CLUSTER_IP" --certificate-authority="$cluster_ca_file" --embed-certs=true --insecure-skip-tls-verify=false
kubectl config set-credentials user --token="$CLUSTER_TOKEN"
kubectl config set-context context --user=user --cluster=cluster
kubectl config use-context context
kubectl describe namespace "default" ||
	kubectl create namespace "default"

kubectl config set-context context --namespace default
