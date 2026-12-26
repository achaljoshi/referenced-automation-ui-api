@compliance @regression
Feature: Framework compliance
  The configuration reference and the Windows documentation agree with the code (the old envDocs and windowsDocs guards, Category C / decision D1)

  # ---- `npm run test:sapgui` means a real SAP GUI ----

  # Points the real run at a remote desktop host that is not configured: it must fail for that reason. If the simulator were
  # still behind it, the scenarios would pass.
  Scenario: a run against the real SAP GUI does not fall back to the simulator
    When I run the real SAP GUI scenarios without any SAP to reach
    Then that run failed because the real transport had nothing to connect to

  # ---- configuration reference: .env.example, README table, .env.local.example (10 tests in the old envDocs spec) ----

  Scenario: Discovery is not vacuous: the scan sees what it should
    Given the repository files as committed
    Then the configuration discovery is not vacuous

  Scenario: (a) every variable this repo reads is documented in .env.example
    Given the repository files as committed
    Then every variable this repo reads is documented in .env.example

  Scenario: (b) every shared key createPlaywrightConfig, the logger and loadEnv read is documented in .env.example
    Given the repository files as committed
    Then every shared key createPlaywrightConfig, the logger and loadEnv read is documented in .env.example

  Scenario: (c) .env.example lists no variable that nothing reads
    Given the repository files as committed
    Then .env.example lists no variable that nothing reads

  Scenario: (c) every pass-through entry is documented, justified, and really not read by any scanned code
    Given the repository files as committed
    Then every pass-through entry is documented, justified, and really not read by any scanned code

  Scenario: (d) every variable block has Read from, Values, Default, Required, Secret and Example lines
    Given the repository files as committed
    Then every variable block has Read from, Values, Default, Required, Secret and Example lines

  Scenario: (e) the README Configuration reference table lists the same keys as .env.example, with the same Secret marks
    Given the repository files as committed
    Then the README Configuration reference table lists the same keys as .env.example, with the same Secret marks

  Scenario: (f) .env.local.example has a placeholder line for every Secret: YES key and nothing real-looking
    Given the repository files as committed
    Then .env.local.example has a placeholder line for every Secret: YES key and nothing real-looking

  Scenario: (g) the quoting TIP appears exactly once in .env.example
    Given the repository files as committed
    Then the quoting TIP appears exactly once in .env.example

  Scenario: the committed .env.<name> files and .env.local.example carry no secret values
    Given the repository files as committed
    Then the committed .env files and .env.local.example carry no secret values

  # ---- envDocs negative controls: each check reports a bad input (7 tests in the old envDocs spec) ----

  Scenario: a key a source reads but .env.example does not list is reported (a)/(b)
    Given the repository files as committed
    Then a key a source reads but .env.example does not list is reported

  Scenario: shell, batch, pipeline and feature readers find real-environment reads and ignore the script's own variables
    Given the repository files as committed
    Then shell, batch, pipeline and feature readers find real-environment reads and ignore the script variables

  Scenario: a documented key nothing reads is reported (c), unless it is on the pass-through list
    Given the repository files as committed
    Then a documented key nothing reads is reported, unless it is on the pass-through list

  Scenario: a block missing a metadata line is reported, naming the line (d)
    Given the repository files as committed
    Then a block missing a metadata line is reported, naming the line

  Scenario: a README table with an extra, a missing or a mismarked key is reported (e)
    Given the repository files as committed
    Then a README table with an extra, a missing or a mismarked key is reported

  Scenario: .env.local.example without a secret, with an unknown key or with a real-looking value is reported (f)
    Given the repository files as committed
    Then .env.local.example without a secret, with an unknown key or with a real-looking value is reported

  Scenario: the quoting TIP count is exact (g)
    Given the repository files as committed
    Then the quoting TIP count is exact

  # ---- commands: every bin the scripts and docs name exists after an install (2 tests in the old windowsDocs spec) ----

  Scenario: every bin a package.json script runs is installed in the node_modules bin folder
    Given the repository files as committed
    Then every bin a package.json script runs is installed in the node_modules bin folder

  Scenario: every `npx <bin>` in the README, docs, scripts, pipeline and .env.example is a real bin
    Given the repository files as committed
    Then every npx command in the README, docs, scripts, pipeline and .env.example is a real bin

  # ---- documentation works in PowerShell (5 tests in the old windowsDocs spec) ----

  Scenario: no README / CONTRIBUTING / docs snippet sets a variable the POSIX way without a PowerShell form nearby
    Given the repository files as committed
    Then no documentation snippet sets a variable the POSIX way without a PowerShell form nearby

  Scenario: no document, script or pipeline file shows `playwright test` with a backslash path
    Given the repository files as committed
    Then no document, script or pipeline file shows playwright test with a backslash path

  Scenario: setup.bat tells a PowerShell user how to set BROWSER and how to run itself
    Given the repository files as committed
    Then setup.bat tells a PowerShell user how to set BROWSER and how to run itself

  Scenario: the VS Code debug configurations run on Windows: they start the Playwright CLI file and pass no backslash path
    Given the repository files as committed
    Then the VS Code debug configurations run on Windows

  Scenario: the README has a "Windows first run" section with the install, the run commands and the common first errors
    Given the repository files as committed
    Then the README has a Windows first run section with the install, the run commands and the common first errors

  # ---- windowsDocs negative controls: each check reports a bad input (5 tests in the old windowsDocs spec) ----

  Scenario: binsOfScripts reads every command of a script, and missingBins names the one that is not installed
    Given the repository files as committed
    Then binsOfScripts reads every command of a script, and missingBins names the one that is not installed

  Scenario: npxCommands finds the command after npx, skips flags, placeholders and prose
    Given the repository files as committed
    Then npxCommands finds the command after npx, skips flags, placeholders and prose

  Scenario: a POSIX-only snippet is flagged and a snippet with a PowerShell form is accepted
    Given the repository files as committed
    Then a POSIX-only snippet is flagged and a snippet with a PowerShell form is accepted

  Scenario: a debug configuration with a .bin shim, a missing program or ${relativeFile} is reported
    Given the repository files as committed
    Then a debug configuration with a .bin shim, a missing program or a relativeFile argument is reported

  Scenario: a backslash path after playwright test is flagged, a forward-slash path is not
    Given the repository files as committed
    Then a backslash path after playwright test is flagged, a forward-slash path is not
