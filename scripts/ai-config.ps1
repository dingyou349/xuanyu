# Read optional local provider settings without exporting secrets to stdout or other services.
function Get-XuanyuAiEnvironment {
    param([Parameter(Mandatory=$true)][string]$Workspace)
    $aiNames = [ordered]@{
        baseUrl = 'XUANYU_AI_BASE_URL'
        apiKey = 'XUANYU_AI_API_KEY'
        model = 'XUANYU_AI_MODEL'
        providerLabel = 'XUANYU_AI_PROVIDER_LABEL'
        allowLoopbackHttp = 'XUANYU_AI_ALLOW_LOOPBACK_HTTP'
        allowedHttpBaseUrl = 'XUANYU_AI_ALLOWED_HTTP_BASE_URL'
        tokenLimitField = 'XUANYU_AI_TOKEN_LIMIT_FIELD'
    }
    $aiValues = @{}
    $aiDocument = $null
    try {
        $aiRoot = [IO.Path]::GetFullPath($Workspace)
        $aiDataDirectory = Join-Path $aiRoot '.data'
        $aiFile = Join-Path $aiDataDirectory 'ai-provider.json'
        if (Test-Path -LiteralPath $aiDataDirectory) {
            $aiDataItem = Get-Item -LiteralPath $aiDataDirectory -Force
            if (($aiDataItem.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0 -or -not $aiDataItem.PSIsContainer) {
                throw 'Invalid data directory'
            }
        }
        if (Test-Path -LiteralPath $aiFile) {
            $aiFileItem = Get-Item -LiteralPath $aiFile -Force
            if ($aiFileItem.PSIsContainer -or ($aiFileItem.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0 -or $aiFileItem.Length -gt 16384) {
                throw 'Invalid provider file'
            }
            $aiText = [IO.File]::ReadAllText($aiFile, [Text.UTF8Encoding]::new($false, $true))
            $aiDocument = [Text.Json.JsonDocument]::Parse($aiText)
            if ($aiDocument.RootElement.ValueKind -ne [Text.Json.JsonValueKind]::Object) { throw 'Expected JSON object' }
            $aiSeen = [Collections.Generic.HashSet[string]]::new([StringComparer]::Ordinal)
            foreach ($aiProperty in $aiDocument.RootElement.EnumerateObject()) {
                if (@($aiNames.Keys) -cnotcontains $aiProperty.Name -or -not $aiSeen.Add($aiProperty.Name)) { throw 'Unsupported or duplicate field' }
                if ($aiProperty.Name -ceq 'allowLoopbackHttp') {
                    if ($aiProperty.Value.ValueKind -notin @([Text.Json.JsonValueKind]::True, [Text.Json.JsonValueKind]::False)) { throw 'Expected boolean' }
                    $aiValues[$aiProperty.Name] = if ($aiProperty.Value.GetBoolean()) { 'true' } else { 'false' }
                } else {
                    if ($aiProperty.Value.ValueKind -ne [Text.Json.JsonValueKind]::String) { throw 'Expected string' }
                    $aiValues[$aiProperty.Name] = $aiProperty.Value.GetString()
                }
            }
        }
        # Treat this as a small literal key/value file, never as PowerShell code.
        # Empty template values do not enable a provider or erase existing JSON settings.
        $aiEnvFile = Join-Path $aiDataDirectory 'ai-provider.env'
        if (Test-Path -LiteralPath $aiEnvFile) {
            $aiEnvItem = Get-Item -LiteralPath $aiEnvFile -Force
            if ($aiEnvItem.PSIsContainer -or ($aiEnvItem.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0 -or $aiEnvItem.Length -gt 16384) {
                throw 'Invalid provider environment file'
            }
            $aiEnvText = [IO.File]::ReadAllText($aiEnvFile, [Text.UTF8Encoding]::new($false, $true))
            $aiEnvSeen = [Collections.Generic.HashSet[string]]::new([StringComparer]::Ordinal)
            foreach ($aiLine in ($aiEnvText -split "`r?`n")) {
                $aiLine = $aiLine.Trim()
                if ($aiLine.Length -eq 0 -or $aiLine.StartsWith('#')) { continue }
                if ($aiLine -cnotmatch '^([A-Z][A-Z0-9_]*)=(.*)$') { throw 'Invalid environment entry' }
                $aiEnvName = $Matches[1]
                $aiEnvValue = $Matches[2].Trim()
                if (-not $aiEnvSeen.Add($aiEnvName)) { throw 'Duplicate environment entry' }
                $aiField = @($aiNames.Keys | Where-Object { $aiNames[$_] -ceq $aiEnvName })
                if ($aiField.Count -ne 1) { throw 'Unsupported environment entry' }
                if ($aiEnvValue.Length -gt 0) { $aiValues[$aiField[0]] = $aiEnvValue }
            }
        }
        foreach ($aiField in $aiNames.Keys) {
            $aiAmbient = [Environment]::GetEnvironmentVariable($aiNames[$aiField], 'Process')
            if ($null -ne $aiAmbient -and $aiAmbient.Length -gt 0) { $aiValues[$aiField] = $aiAmbient }
        }
        $aiHasProviderFields = $false
        foreach ($aiRequiredField in @('baseUrl', 'apiKey', 'model')) {
            if ($aiValues.ContainsKey($aiRequiredField)) { $aiHasProviderFields = $true }
        }
        # Optional deployment defaults alone must not enable a provider.
        if (-not $aiHasProviderFields) { return @{} }
        foreach ($aiRequiredField in @('baseUrl', 'apiKey', 'model')) {
            if (-not $aiValues.ContainsKey($aiRequiredField) -or [string]::IsNullOrWhiteSpace($aiValues[$aiRequiredField])) { throw 'Incomplete provider configuration' }
            $aiValues[$aiRequiredField] = $aiValues[$aiRequiredField].Trim()
        }
        if ($aiValues.apiKey.Length -gt 4096 -or $aiValues.apiKey -match '[\x00-\x20\x7f]') { throw 'Invalid API key' }
        if ($aiValues.model.Length -gt 160 -or $aiValues.model -match '[\x00-\x20\x7f]') { throw 'Invalid model' }
        if ($aiValues.baseUrl.Length -gt 2048 -or $aiValues.baseUrl -match '[\x00-\x20\x7f]') { throw 'Invalid base URL' }
        $aiAllowHttp = $false
        if ($aiValues.ContainsKey('allowLoopbackHttp')) {
            switch ($aiValues.allowLoopbackHttp.Trim().ToLowerInvariant()) {
                'true' { $aiAllowHttp = $true }
                'false' { $aiAllowHttp = $false }
                default { throw 'Invalid development flag' }
            }
        }
        $aiUri = $null
        if (-not [Uri]::TryCreate($aiValues.baseUrl, [UriKind]::Absolute, [ref]$aiUri)) { throw 'Invalid base URL' }
        if ([string]::IsNullOrWhiteSpace($aiUri.Host) -or $aiUri.UserInfo.Length -gt 0 -or $aiUri.Query.Length -gt 0 -or $aiUri.Fragment.Length -gt 0) { throw 'Unsafe base URL' }
        $aiAllowedHttpBase = ''
        if ($aiValues.ContainsKey('allowedHttpBaseUrl')) {
            $aiAllowedUri = $null
            if (-not [Uri]::TryCreate($aiValues.allowedHttpBaseUrl.Trim(), [UriKind]::Absolute, [ref]$aiAllowedUri)) { throw 'Invalid allowed HTTP base URL' }
            if ($aiAllowedUri.Scheme -ne 'http' -or [string]::IsNullOrWhiteSpace($aiAllowedUri.Host) -or $aiAllowedUri.UserInfo.Length -gt 0 -or $aiAllowedUri.Query.Length -gt 0 -or $aiAllowedUri.Fragment.Length -gt 0) { throw 'Invalid allowed HTTP base URL' }
            $aiAllowedHttpBase = $aiAllowedUri.AbsoluteUri.TrimEnd('/')
        }
        $aiBase = $aiUri.AbsoluteUri.TrimEnd('/')
        if ($aiUri.Scheme -ne 'https' -and -not ($aiUri.Scheme -eq 'http' -and (($aiAllowHttp -and $aiUri.IsLoopback) -or ($aiAllowedHttpBase -cne '' -and $aiAllowedHttpBase -ceq $aiBase)))) { throw 'HTTPS or an exact HTTP authorization required' }
        $aiLabel = if ($aiValues.ContainsKey('providerLabel')) { $aiValues.providerLabel.Trim() } else { '兼容云端' }
        if ($aiLabel.Length -lt 1 -or $aiLabel.Length -gt 80 -or $aiLabel -match '[\x00-\x1f\x7f]') { throw 'Invalid provider label' }
        $aiTokenLimitField = if ($aiValues.ContainsKey('tokenLimitField')) { $aiValues.tokenLimitField.Trim() } else { 'max_tokens' }
        if (@('max_tokens', 'max_completion_tokens') -cnotcontains $aiTokenLimitField) { throw 'Invalid output limit field' }
        $result = @{
            XUANYU_AI_BASE_URL = $aiBase
            XUANYU_AI_API_KEY = $aiValues.apiKey
            XUANYU_AI_MODEL = $aiValues.model
            XUANYU_AI_PROVIDER_LABEL = $aiLabel
            XUANYU_AI_ALLOW_LOOPBACK_HTTP = if ($aiAllowHttp) { 'true' } else { 'false' }
            XUANYU_AI_TOKEN_LIMIT_FIELD = $aiTokenLimitField
        }
        if ($aiAllowedHttpBase -cne '') { $result.XUANYU_AI_ALLOWED_HTTP_BASE_URL = $aiAllowedHttpBase }
        return $result
    } catch {
        # Never interpolate the original exception, URL, JSON or secret values.
        throw 'AI_CONFIG_INVALID: AI配置无效，请检查配置字段、地址和 HTTP 授权设置。'
    } finally {
        if ($null -ne $aiDocument) { $aiDocument.Dispose() }
    }
}
