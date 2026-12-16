param (
    [int]$Sleep = 120,
    [string]$Branch = "main",
    [string]$MsgType = "file",
    [string]$Msg = "",
    [string]$File = "",
    [switch]$OnlyViz
)

function gitpushpublicsleepdeploysetprivate {
    param (
        [int]$Sleep = 120,
        [string]$Branch = "main",
        [string]$MsgType = "file",
        [string]$Msg = "",
        [string]$File = "",
        [switch]$OnlyViz
    )
    Write-Host "--------------------------------------------------------"
    if ($OnlyViz) {
        Write-Host "Changing visibility only. Skipping Git operations." -ForegroundColor Cyan
    }
    Write-Host "Making repository public..."
    gh repo edit --visibility public --accept-visibility-change-consequences
    if ($LASTEXITCODE -ne 0) {
        throw "Could not make the repository public. Check its visibility."
    }
    try {
        if (-not $OnlyViz) {
            git add .
            if ($MsgType -eq "file") {
                git commit -F $File
            } else {
                $commitMessage = Read-Host "Enter commit message"
                git commit -m "$commitMessage"
            }
            git push origin $Branch
        }

        Write-Host "Waiting $Sleep seconds before restoring private visibility..."
        $sleepEnd = (Get-Date).AddSeconds($Sleep)
        while ((Get-Date) -lt $sleepEnd) {
            $remaining = $sleepEnd - (Get-Date)
            Write-Host -NoNewline "`rTime remaining: $([math]::Ceiling($remaining.TotalSeconds)) seconds     " -ForegroundColor DarkGray
            Start-Sleep -Milliseconds 1000
        }
        Write-Host "Finished sleeping for $Sleep seconds."
    } finally {
        Write-Host "Making repository private again..." -ForegroundColor Green
        gh repo edit --visibility private --accept-visibility-change-consequences
        if ($LASTEXITCODE -ne 0) {
            throw "Could not restore private visibility. The repository may still be public."
        }
    }
    Write-Host "--------------------------------------------------------"
}

if ($OnlyViz) {
    Push-Location -LiteralPath (Split-Path -Parent $PSScriptRoot) -ErrorAction Stop
}
try {
    GitPushPublicSleepDeploySetPrivate @PSBoundParameters
} finally {
    if ($OnlyViz) { Pop-Location }
}
