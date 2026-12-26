@sapgui @smoke @real-sap
Feature: SAP can be reached
  As a tester of flows that cross SAP
  I want proof that the SAP GUI, the connection and the user work
  So that a failing flow points at the flow and not at the set-up

  # @real-sap: `npm run test:sapgui` runs these against a real SAP GUI; `npm test` runs them on the built-in simulator. They only
  # look, nothing is saved. The order scenarios are not tagged: they create sales orders with the simulator's sample data and do
  # not clean up. Tag your own once they use data of your system and register a cleanup (`sapData.record`).

  Scenario: Logging on reaches SAP Easy Access
    Given I am logged on to SAP
    Then the screen title contains "SAP Easy Access"

  Scenario: A transaction opens without an error
    Given I am logged on to SAP
    When I open transaction "{{env:SAP_SAMPLE_TCODE|SU3}}"
    Then the screen title does not contain "SAP Easy Access"
    And the status bar does not show an error
