# Read database settings without printing the password. Explicit deployment variables win.
function Get-HorosaAiHistoryEnvironment {
    param([Parameter(Mandatory=$true)][string]$Workspace)
    $names = @('HOROSA_AI_HISTORY_JDBC_URL','HOROSA_AI_HISTORY_USERNAME','HOROSA_AI_HISTORY_PASSWORD')
    $explicit = @{}
    foreach ($name in $names) {
        $value = [Environment]::GetEnvironmentVariable($name, 'Process')
        if (-not [string]::IsNullOrWhiteSpace($value)) { $explicit[$name] = $value }
    }
    if ($explicit.Count -gt 0) {
        if ($explicit.Count -ne 3 -or -not $explicit.HOROSA_AI_HISTORY_JDBC_URL.StartsWith('jdbc:postgresql:')) {
            throw 'AI_HISTORY_CONFIG_INVALID: PostgreSQL 配置不完整。'
        }
        return $explicit
    }
    $runtime = Join-Path ([IO.Path]::GetFullPath($Workspace)) '.runtime'
    $file = Join-Path $runtime 'ai-postgres.env'
    if (-not (Test-Path -LiteralPath $file)) { return @{} }
    try {
        $directory = Get-Item -LiteralPath $runtime -Force
        $item = Get-Item -LiteralPath $file -Force
        if (($directory.Attributes -band [IO.FileAttributes]::ReparsePoint) -or
            ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -or $item.PSIsContainer -or $item.Length -gt 1024) { throw 'invalid file' }
        $values = @{}
        foreach ($line in ([IO.File]::ReadAllLines($file, [Text.UTF8Encoding]::new($false, $true)))) {
            if ($line -cnotmatch '^(HOROSA_AI_PG_PASSWORD|HOROSA_AI_PG_PORT)=([^\s]+)$' -or $values.ContainsKey($Matches[1])) { throw 'invalid entry' }
            $values[$Matches[1]] = $Matches[2]
        }
        if ($values.Count -ne 2 -or $values.HOROSA_AI_PG_PASSWORD -notmatch '^[A-Za-z0-9_-]{16,128}$' -or
            $values.HOROSA_AI_PG_PORT -notmatch '^\d{1,5}$' -or [int]$values.HOROSA_AI_PG_PORT -lt 1 -or [int]$values.HOROSA_AI_PG_PORT -gt 65535) { throw 'invalid values' }
        return @{
            HOROSA_AI_HISTORY_JDBC_URL = 'jdbc:postgresql://127.0.0.1:' + $values.HOROSA_AI_PG_PORT + '/horosa_ai'
            HOROSA_AI_HISTORY_USERNAME = 'horosa_ai'
            HOROSA_AI_HISTORY_PASSWORD = $values.HOROSA_AI_PG_PASSWORD
        }
    } catch { throw 'AI_HISTORY_CONFIG_INVALID: 本地 PostgreSQL 配置无效。' }
}
