#!/bin/bash
set -e

VALID_COMPONENTS="frontend, backend, worker, demo, frontend-new, backend-new, worker-new, demo-new"

if [ -z "$1" ]; then
  echo "Usage: ./update-component.sh <component-name>"
  echo "Example: ./update-component.sh backend"
  echo "Valid components: $VALID_COMPONENTS"
  exit 1
fi

COMPONENT=$1
NAMESPACE="message-app"
CLUSTER_NAME="vibe-new"

# Switch kubectl context to ensure deployment goes to the new cluster
kubectl config use-context kind-$CLUSTER_NAME

# Refreshes backend-secret / backend-config from the root .env. The gateway
# (backend) and the worker share both, so either component refreshes them.
refresh_backend_config() {
    ENV_FILE=""
    for candidate in ".env" "apps/gateway/.env" "apps/server/.env"; do
        if [ -f "$candidate" ]; then
            ENV_FILE="$candidate"
            break
        fi
    done

    if [ -n "$ENV_FILE" ]; then
        echo "Updating backend-secret from $ENV_FILE..."
        if command -v ip &> /dev/null; then
            HOST_IP=$(ip -4 route get 1.1.1.1 | grep -P -o 'src \K\S+')
        else
            HOST_IP="host.docker.internal"
        fi
        cp "$ENV_FILE" .env.k8s
        sed -i -E "/^(DATABASE_URL|REDIS_HOST|REDIS_URL)=/ { s/localhost/$HOST_IP/g; s/127\.0\.0\.1/$HOST_IP/g; }" .env.k8s
        kubectl create secret generic backend-secret \
            --from-env-file=.env.k8s \
            -n $NAMESPACE --dry-run=client -o yaml | kubectl apply -f -

        # Refresh the backend configmap
        echo "Updating backend-config ConfigMap from $ENV_FILE..."
        PORT_VAL=$(grep '^PORT=' .env.k8s | cut -d '=' -f2 | tr -d '\r')
        ENV_VAL=$(grep '^NODE_ENV=' .env.k8s | cut -d '=' -f2 | tr -d '\r')
        CORS_VAL=$(grep '^FRONTEND_URL=' .env.k8s | cut -d '=' -f2 | tr -d '\r')
        ALLOWED_VAL=$(grep '^ALLOWED_ORIGINS=' .env.k8s | cut -d '=' -f2 | tr -d '\r')

        # Assign actual default values if missing
        [ -z "$PORT_VAL" ] && PORT_VAL="5000"
        [ -z "$ENV_VAL" ] && ENV_VAL="production"
        [ -z "$CORS_VAL" ] && CORS_VAL="http://localhost"

        kubectl create configmap backend-config \
            --from-literal=PORT="${PORT_VAL}" \
            --from-literal=NODE_ENV="${ENV_VAL}" \
            --from-literal=CORS_ORIGIN="${CORS_VAL}" \
            --from-literal=ALLOWED_ORIGINS="${ALLOWED_VAL}" \
            -n $NAMESPACE --dry-run=client -o yaml | kubectl apply -f -

        rm .env.k8s
    else
        echo "⚠️ Warning: .env file not found at the repository root. Skipping secret and configmap updates."
        echo "The deployment will proceed using the existing backend-secret and backend-config."
    fi
}

case $COMPONENT in
  frontend|frontend-new)
    DOCKERFILE="./apps/frontend/Dockerfile"
    IMAGE="local/frontend:latest"
    DEPLOYMENT="frontend"
    ;;
  backend|backend-new)
    DOCKERFILE="./apps/gateway/Dockerfile"
    IMAGE="local/server:latest"
    DEPLOYMENT="backend"
    refresh_backend_config
    ;;
  worker|worker-new)
    DOCKERFILE="./apps/worker-service/Dockerfile"
    IMAGE="local/worker:latest"
    DEPLOYMENT="worker"
    refresh_backend_config
    ;;
  demo|demo-new)
    DOCKERFILE="./apps/notification-demo/Dockerfile"
    IMAGE="local/demo:latest"
    DEPLOYMENT="demo"
    ;;
  *)
    echo "Invalid component: $COMPONENT"
    echo "Valid components: $VALID_COMPONENTS"
    exit 1
    ;;
esac

echo "Step 1/3: Rebuilding Docker image for $COMPONENT (using Monorepo Root Context)..."
docker build -f $DOCKERFILE -t $IMAGE .

echo "Step 2/3: Loading image into KIND cluster '$CLUSTER_NAME'..."
kind load docker-image $IMAGE --name $CLUSTER_NAME

echo "Step 3/3: Applying manifest and restarting Kubernetes deployment to pick up the new image..."
case $DEPLOYMENT in
  backend)
    # Apply updated backend manifests (e.g. envFrom, GATEWAY_PORT, NOTIFICATION_URL)
    # for clusters set up before the gateway/worker split.
    kubectl apply -f k8s/backend-service.yaml
    kubectl apply -f k8s/backend-deployment.yaml
    ;;
  worker)
    # Creates the worker deployment on clusters set up before the gateway/worker split.
    kubectl apply -f k8s/worker-deployment.yaml
    ;;
  frontend)
    kubectl apply -f k8s/frontend-deployment.yaml
    ;;
  demo)
    kubectl apply -f k8s/demo-deployment.yaml
    ;;
esac
kubectl rollout restart deployment/$DEPLOYMENT -n $NAMESPACE

echo "✅ Update initiated for $COMPONENT. Kubernetes is restarting the pods."
echo "Run 'kubectl get pods -n $NAMESPACE -w' to monitor progress."
