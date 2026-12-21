@sapgui @smoke
Feature: SAP UI5 helpers on a web page
  The SAP package's byControlId / waitForUI5Ready library functions, isolated on the sample app's
  UI5-style page (the old tests/sapHelpers.spec.ts, Category A). sap-sales-order.feature uses the SAP
  helpers end-to-end through the GUI steps but does not isolate these two; they live in their own
  feature because their system under test is the web page, not the SAP GUI session that
  sap-sales-order.feature's Background logs on to.

  Scenario: byControlId matches on the logical id suffix, ignoring the UI5-generated prefix
    Given I open the page "/fiori-style.html"
    Then the element found by control id "addToCartBtn" is visible with the element id "__component0---mainView--addToCartBtn"

  Scenario: waitForUI5Ready waits out a transient busy indicator
    Given I open the page "/fiori-style.html"
    When I click the element found by control id "addToCartBtn"
    And I wait for UI5 to be ready
    Then the busy overlay is hidden
