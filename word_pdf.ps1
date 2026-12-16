param([string]$InputFile,[string]$OutputFile)
$ErrorActionPreference = 'Stop'
$office=$null
$document=$null
try {
    $office=New-Object -ComObject Word.Application
    $office.Visible=$false
    $office.DisplayAlerts=0
    $office.AutomationSecurity=3
    $oldLinks=$office.Options.UpdateLinksAtOpen
    $office.Options.UpdateLinksAtOpen=$false
    $document=$office.Documents.Open($InputFile,$false,$true,$false,'PaperKit-NoPassword')
    $document.ExportAsFixedFormat($OutputFile,17)
} finally {
    if($document){$document.Close(0)}
    if($office){
        if($null -ne $oldLinks){$office.Options.UpdateLinksAtOpen=$oldLinks}
        $office.Quit(0)
    }
}
