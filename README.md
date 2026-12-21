# Form & Field

A one-page lifestyle storefront demo, built with HTML, CSS, and vanilla JavaScript. Includes six original SVG product illustrations, category filters, price sorting, a persistent shopping bag, quantity controls, and a simulated checkout.

**Azure demo:** https://app-formfield-vc261221.wittyground-4aca968b.eastus.azurecontainerapps.io

**Demo only:** no backend, inventory, customer accounts, real payments, or personal data collection. Prices are USD. Simulated shipping is $8, free at $100. Product color dots are decorative, not variant selectors. Bags are saved only in the browser; maximum 20 of each product.

## Run locally

Requires Node.js 24+; no npm dependencies or installation needed.

```powershell
npm start
```

Open http://127.0.0.1:3000. Run cart tests with `npm test`.

## Azure deployment

- **ACR Basic** stores container images; admin credentials are disabled.
- **Azure Container Apps Consumption** runs the unprivileged Nginx container on port 8080 with 0.25 vCPU, 0.5 GiB RAM, zero minimum replicas, and one maximum replica.
- The app uses a dedicated user-assigned identity with `AcrPull`.
- GitHub Actions uses a separate user-assigned identity with environment-scoped OIDC, `AcrPush` and `Reader` on the registry, `Container Apps Contributor` on this app only, and `Reader` on its hosting environment. Registry `Reader` permits Azure CLI metadata lookup; `AcrPush` alone covers only image operations.
- Azure passwords, publish profiles, and registry credentials are **not needed** in GitHub Secrets. Non-secret identifiers are GitHub environment variables.

Provisioning requires Azure CLI, GitHub CLI, Azure permissions to create resources/managed identities/role assignments, and repository admin access:

```powershell
.\infra\provision.ps1 -SubscriptionId '<subscription-id>' -Suffix '<unique-lowercase-alphanumeric-suffix>'
```

The script creates `rg-formfield-demo` for the app/registry and `rg-formfield-demo-ci` for the deployment identity. It configures the GitHub `demo` environment to allow only `main`. Review the resource names before rerunning against an existing deployment. Application logs are not exported to Log Analytics, avoiding a separate log workspace charge.

The original B1 Web App deployment was blocked by zero effective subscription quota in East US, East US 2, Central US, and West US 2. Container Apps was selected as the approved fallback; no paid App Service plan is required.

### GitHub Actions

[The deployment workflow](.github/workflows/deploy.yml) runs tests and builds/smoke-tests the container on pushes and pull requests. Only a push to `main` or a manual run on `main` deploys it to the `demo` environment. CI passes a built image artifact to deployment; deployment pushes a commit-tagged image to ACR, updates Container Apps, and verifies the live commit via `/version.txt` plus `/health`.

The `demo` environment contains these **variables**:

| Variable | Purpose |
|---|---|
| `AZURE_CLIENT_ID` | GitHub deployment managed identity client ID |
| `AZURE_TENANT_ID` | Entra tenant |
| `AZURE_SUBSCRIPTION_ID` | Target subscription |
| `AZURE_RESOURCE_GROUP` | App resource group |
| `AZURE_CONTAINER_APP_NAME` | Container App name |
| `ACR_NAME` | Registry resource name, without hostname |

No secrets are configured intentionally. GitHub obtains short-lived Azure tokens through OIDC. The demo auto-deploys; add required reviewers to the GitHub environment if manual approval is desired. Fork pull requests never receive Azure deployment permission.

## Cost and cleanup

**ACR Basic incurs ongoing charges**, even with no visitors (typically about $5/month, subject to current regional pricing). Container Apps Consumption is usage-based, can scale to zero, and may fall within its monthly free grant for light demos; charges are not guaranteed to be zero. The first request after idle may experience a cold start. ACR retains commit-tagged images; remove old images periodically. GitHub artifact retention is one day.

To remove this demo, first disable the deployment workflow in GitHub Actions, then delete **only the two resource groups created for this demo** in the Azure portal. This removes the Container App, its environment, ACR, and managed identities. Remove the GitHub `demo` environment when no longer needed. Deletion permanently removes the registry images; confirm no other workloads share the groups before deleting.