param(
    [Parameter(Mandatory)][string]$SubscriptionId,
    [string]$Location = 'eastus',
    [string]$ResourceGroup = 'rg-formfield-demo',
    [string]$IdentityResourceGroup = 'rg-formfield-demo-ci',
    [string]$Repository = 'vanchaudhary/AISDLC_EcomWebsite',
    [string]$Suffix = 'ffdemo'
)

$ErrorActionPreference = 'Stop'

function Invoke-Az {
    $result = & az @args
    if ($LASTEXITCODE -ne 0) { throw "Azure CLI failed: az $($args -join ' ')" }
    return $result
}

function Invoke-Gh {
    $result = & gh @args
    if ($LASTEXITCODE -ne 0) { throw "GitHub CLI failed: gh $($args -join ' ')" }
    return $result
}

Invoke-Az account set --subscription $SubscriptionId
$tenant = Invoke-Az account show --query tenantId -o tsv
$oidc = Invoke-Gh api "repos/$Repository/actions/oidc/customization/sub" | ConvertFrom-Json
if (-not $oidc.use_default) {
    throw 'This repository has a custom OIDC subject template. Review its claims before provisioning trust.'
}
$subjectPrefix = if ($oidc.sub_claim_prefix) { $oidc.sub_claim_prefix } else { "repo:$Repository" }
$registry = "acrformfield$Suffix"
$containerApp = "app-formfield-$Suffix"
$environment = "env-formfield-$Suffix"
$runtimeIdentityName = "id-formfield-pull-$Suffix"
$identityName = "id-formfield-deploy-$Suffix"

Invoke-Az group create --name $ResourceGroup --location $Location --tags project=formfield environment=demo --output none
Invoke-Az group create --name $IdentityResourceGroup --location $Location --tags project=formfield environment=demo --output none
Invoke-Az acr create --resource-group $ResourceGroup --name $registry --location $Location --sku Basic --admin-enabled false --output none
$acr = Invoke-Az acr show --resource-group $ResourceGroup --name $registry --output json | ConvertFrom-Json
Invoke-Az identity create --resource-group $ResourceGroup --name $runtimeIdentityName --location $Location --output none
$runtimeIdentity = Invoke-Az identity show --resource-group $ResourceGroup --name $runtimeIdentityName --output json | ConvertFrom-Json
Invoke-Az role assignment create --assignee-object-id $runtimeIdentity.principalId --assignee-principal-type ServicePrincipal --role AcrPull --scope $acr.id --output none
Invoke-Az containerapp env create --resource-group $ResourceGroup --name $environment --location $Location --logs-destination none --output none
$containerEnvironment = Invoke-Az containerapp env show --resource-group $ResourceGroup --name $environment --output json | ConvertFrom-Json
Invoke-Az containerapp create --resource-group $ResourceGroup --name $containerApp --environment $environment --image nginxinc/nginx-unprivileged:stable-alpine --target-port 8080 --ingress external --transport http --min-replicas 0 --max-replicas 1 --cpu 0.25 --memory 0.5Gi --revisions-mode single --user-assigned $runtimeIdentity.id --output none
$app = Invoke-Az containerapp show --resource-group $ResourceGroup --name $containerApp --output json | ConvertFrom-Json
Invoke-Az containerapp registry set --resource-group $ResourceGroup --name $containerApp --server $acr.loginServer --identity $runtimeIdentity.id --output none

Invoke-Az identity create --resource-group $IdentityResourceGroup --name $identityName --location $Location --output none
$identity = Invoke-Az identity show --resource-group $IdentityResourceGroup --name $identityName --output json | ConvertFrom-Json
Invoke-Az identity federated-credential create --resource-group $IdentityResourceGroup --identity-name $identityName --name github-demo --issuer https://token.actions.githubusercontent.com --subject "${subjectPrefix}:environment:demo" --audiences api://AzureADTokenExchange --output none
Invoke-Az role assignment create --assignee-object-id $identity.principalId --assignee-principal-type ServicePrincipal --role AcrPush --scope $acr.id --output none
Invoke-Az role assignment create --assignee-object-id $identity.principalId --assignee-principal-type ServicePrincipal --role Reader --scope $acr.id --output none
Invoke-Az role assignment create --assignee-object-id $identity.principalId --assignee-principal-type ServicePrincipal --role 'Container Apps Contributor' --scope $app.id --output none
Invoke-Az role assignment create --assignee-object-id $identity.principalId --assignee-principal-type ServicePrincipal --role Reader --scope $containerEnvironment.id --output none

# Only main may deploy; OIDC trust is bound to this GitHub environment.
Invoke-Gh api --method PUT "repos/$Repository/environments/demo" --silent
$branchPolicy = '{"deployment_branch_policy":{"protected_branches":false,"custom_branch_policies":true}}'
$branchPolicy | & gh api --method PUT "repos/$Repository/environments/demo" --input - --silent
if ($LASTEXITCODE -ne 0) { throw 'Unable to configure the demo environment' }
$existingPolicies = Invoke-Gh api "repos/$Repository/environments/demo/deployment-branch-policies" --jq '.branch_policies[].name'
if ('main' -notin @($existingPolicies)) {
    Invoke-Gh api --method POST "repos/$Repository/environments/demo/deployment-branch-policies" -f name=main -f type=branch --silent
}
$variables = @{
    AZURE_CLIENT_ID = $identity.clientId
    AZURE_TENANT_ID = $tenant
    AZURE_SUBSCRIPTION_ID = $SubscriptionId
    AZURE_RESOURCE_GROUP = $ResourceGroup
    AZURE_CONTAINER_APP_NAME = $containerApp
    ACR_NAME = $registry
}
foreach ($item in $variables.GetEnumerator()) {
    Invoke-Gh variable set $item.Key --repo $Repository --env demo --body $item.Value
}
[PSCustomObject]@{
    ResourceGroup = $ResourceGroup
    IdentityResourceGroup = $IdentityResourceGroup
    Registry = $acr.loginServer
    ContainerApp = $containerApp
    Url = "https://$($app.properties.configuration.ingress.fqdn)"
    Identity = $identityName
} | Format-List
