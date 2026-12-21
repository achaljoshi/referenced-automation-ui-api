@utils @regression
Feature: The utils package this repo builds on
  A thin import check, not a re-test of utils: utils has its own suite (crypto, dates, random data,
  JSON/YAML/CSV/Excel, schema validation, SMTP/SFTP/SQLite ...). All this repo needs to know is that the
  pieces IT builds on - the shared Playwright config, the logger, the correlation id, {{placeholders}} -
  resolve from the installed package and still work, so a mismatched install fails here with a clear
  name (the old tests/utilsMethods.spec.ts, Category B).

  Scenario: the config factory, logger, config reader, placeholders and correlation id resolve and work
    Then the utils config factory, logger and config reader are exported functions
    And a scenario variable interpolates a uuid placeholder
    And a correlation id is visible inside its scope
