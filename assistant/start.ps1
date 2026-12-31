param([Parameter(Mandatory)][string]$McpDirectory, [switch]$LiveCheck, [switch]$CheckOnly, [switch]$Groq, [switch]$MemoryCheck, [int]$GroqPort=8001)
$ErrorActionPreference = 'Stop'
$python = (Resolve-Path (Join-Path $McpDirectory '.venv\Scripts\python.exe')).Path
$env:MCP_SERVER = (Resolve-Path (Join-Path $McpDirectory 'server.py')).Path
foreach ($file in '.env', '.env.local') {
    $path = Join-Path $PSScriptRoot "../$file"
    if (Test-Path $path) {
        foreach ($line in Get-Content -LiteralPath $path) {
            if ($line -match '^(VITE_SUPABASE_URL|VITE_SUPABASE_ANON_KEY)=(.+)$') {
                [Environment]::SetEnvironmentVariable($Matches[1], $Matches[2].Trim().Trim('"').Trim("'"), 'Process')
            }
        }
    }
}
if (!$env:VITE_SUPABASE_URL -or !$env:VITE_SUPABASE_ANON_KEY) { throw 'Missing Supabase settings' }
if ($Groq) {

    $oldKey = $env:GROQ_API_KEY
    $oldGemini = $env:GEMINI_API_KEY
    try {
        $env:GEMINI_API_KEY = $null
        if (!$oldKey) {
            $secret = Read-Host 'Groq API key' -AsSecureString
            $env:GROQ_API_KEY = [System.Net.NetworkCredential]::new('', $secret).Password
        }
        if (!$env:GROQ_API_KEY) { throw 'Missing Groq key' }
        if ($MemoryCheck) { & $python "$PSScriptRoot/smoke.py" --groq --memory }
        elseif ($LiveCheck -or $CheckOnly) {
            & $python "$PSScriptRoot/smoke.py" --groq
            if ($CheckOnly) { return }
        }
        & $python -m uvicorn api:app --app-dir $PSScriptRoot --host 127.0.0.1 --port $GroqPort
    } finally {
        $env:GROQ_API_KEY = $oldKey
        $env:GEMINI_API_KEY = $oldGemini
    }
    return
}
$previous = $env:GEMINI_API_KEY
try {
    if (!$previous) {
        $key = Read-Host 'Gemini API key' -AsSecureString
        $env:GEMINI_API_KEY = [System.Net.NetworkCredential]::new('', $key).Password
    }
    if (!$env:GEMINI_API_KEY) { throw 'Missing Gemini key' }
    if ($LiveCheck -or $CheckOnly) { & $python "$PSScriptRoot/smoke.py" }
    if ($CheckOnly) { return }
    & $python -m uvicorn api:app --app-dir $PSScriptRoot --host 127.0.0.1 --port 8000
} finally {
    $env:GEMINI_API_KEY = $previous
}
