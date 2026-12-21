@converters @regression
Feature: The converters produce the committed generated features
  The two converters (ui-codegen-to-playwright from the UI package, api-curl-to-playwright from the API
  package) are run here the way a user runs them. The features they produce are committed in features/
  and run in this suite; this fails if those files drift from what the converters produce today
  (e.g. after upgrading a package). Decision D3: the drift guard compares generated FEATURES.

  Scenario: the committed generated UI feature is what ui-codegen-to-playwright makes of recordings/
    When I run the converter "ui-codegen-to-playwright" on "recordings/profile-and-dashboard.spec.ts" with --stdout
    Then the converter run succeeded
    And the converter output equals the committed file "features/generated-profile-and-dashboard.feature"
    And the converter notes contain "waitForTimeout(1000) was removed"

  Scenario: the committed generated API feature is what api-curl-to-playwright makes of curl/
    When I run the API converter on "curl/auth.curl" into a scratch folder
    Then the converter run succeeded
    And the generated feature equals the committed file "features/generated-auth.feature"
    And the generated feature reads the password from the environment instead of writing it
    And the converter notes contain "API_PASSWORD"

  Scenario: the converters refuse input that is not theirs, with a message that says what they expect
    When I run the converter "ui-codegen-to-playwright" on "curl/auth.curl" with --stdout
    Then the converter failed with a message matching "No Playwright test found"
    When I run the converter "api-curl-to-playwright" on "recordings/profile-and-dashboard.spec.ts" with --stdout
    Then the converter failed with a message matching "No curl commands found"
