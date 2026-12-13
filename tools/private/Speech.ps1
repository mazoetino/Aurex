param([Parameter(Mandatory=$true)][ValidateSet('listen','speak','test')][string]$Mode)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
[Console]::InputEncoding = New-Object System.Text.UTF8Encoding($false)
Add-Type -AssemblyName System.Speech
$mic = $null
$voice = $null
$stream = $null
try {
 if ($Mode -eq 'speak') {
  $voice = New-Object System.Speech.Synthesis.SpeechSynthesizer
  $voice.SetOutputToDefaultAudioDevice()
  $voice.Speak([Console]::In.ReadToEnd())
  exit 0
 }
 if ($Mode -eq 'test') {
  $stream = New-Object System.IO.MemoryStream
  $voice = New-Object System.Speech.Synthesis.SpeechSynthesizer
  $voice.SetOutputToWaveStream($stream)
  $voice.Speak('open calendar')
  $voice.SetOutputToNull()
  if ($stream.Length -lt 1000) {throw 'No audio generated'}
  Write-Output 'Windows synthesis produced WAV audio.'
  $stream.Position = 0
  $mic = New-Object System.Speech.Recognition.SpeechRecognitionEngine($voice.Voice.Culture)
  $builder = New-Object System.Speech.Recognition.GrammarBuilder
  $builder.Culture = $mic.RecognizerInfo.Culture
  $builder.Append('open calendar')
  $mic.LoadGrammar([System.Speech.Recognition.Grammar]::new($builder))
  $mic.SetInputToWaveStream($stream)
  $result = $mic.Recognize([TimeSpan]::FromSeconds(8))
  if (!$result -or $result.Text -ne 'open calendar') { throw 'Local recognition check failed' }
  Write-Output 'Windows speech recognition passed using synthetic input.'
  exit 0
 }
 $mic = New-Object System.Speech.Recognition.SpeechRecognitionEngine
 $mic.LoadGrammar([System.Speech.Recognition.DictationGrammar]::new())
 $mic.SetInputToDefaultAudioDevice()
 $result = $mic.Recognize([TimeSpan]::FromSeconds(8))
 if (!$result -or $result.Confidence -lt 0.45) { exit 2 }
 [Console]::Write($result.Text)
} finally {
 if ($mic) { $mic.Dispose() }
 if ($voice) { $voice.Dispose() }
 if ($stream) { $stream.Dispose() }
}
