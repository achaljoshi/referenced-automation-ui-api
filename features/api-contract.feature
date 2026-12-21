@api @regression
Feature: The API package this repo builds on
  A thin import check, not a re-test of the API package: it has its own suite (every HTTP method, auth
  providers, pagination, XML, recording and playback ...). All this repo needs to know is that what IT
  composes - ApiClient on a Playwright request context, MockServer, mockApiRoute, the Gherkin steps -
  resolves from the installed package and makes one real round trip (the old tests/apiMethods.spec.ts).
  It was the Phase 3 Category E candidate: the coverage check in docs/BDD_CONVERSION.md found its
  assertions exercised by the hybrid features but never asserted there, so it converts (Category B)
  instead of being deleted.

  Scenario: ApiClient talks to a MockServer over a real request; the steps and route mocking are exported
    Then the API package exports mockApiRoute and registerApiSteps as functions
    When an ApiClient on its own request context requests "/ping" from a started MockServer
    Then the mock server response status is 200
    And the mock server response field "pong" is true
