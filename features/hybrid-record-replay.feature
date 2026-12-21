@hybrid @regression
Feature: Record through the API steps, replay inside a UI flow
  Plan §5a, the Phase 3 integration proof for the whole record-and-play requirement: the profile API
  traffic of the signed-in hybrid flow is recorded with the API package's recordApiTraffic and saved as
  a named recording; a later scenario replays that recording with playApiRecording and the profile page
  renders the recorded answer for a browser that never logged in. The replay refuses any request it has
  no recording for (onMiss defaults to fail), so the rendered name can only have come from the recording:
  anonymously, the real API answers the login prompt instead, as the first steps of the record scenario
  and features/mocked-profile.feature show. The replay first rewrites the recorded origins to this
  landscape's host (each worker's sample server sits on its own port), the same portability a recording
  reused against another environment would need.

  Scenario: Records the profile API traffic of the signed-in flow as the recording "hybrid-profile"
    Given I open the page "/profile.html"
    Then I should see "Please log in to see your profile"
    When I send a POST request to "/login" with JSON:
      """
      { "username": "ada", "password": "{{env:HYBRID_PASSWORD|secret}}" }
      """
    Then the response status is 200
    When I start recording the page traffic for "**/api/profile" as the recording "hybrid-profile"
    And I reload the page
    Then the profile name reads "Ada Lovelace"
    When I save the API recording
    Then the saved recording has 1 entry for "/api/profile" with status 200

  Scenario: Replays the recording "hybrid-profile" and the page renders it without a login
    Given the API recording "hybrid-profile" is replayed for "**/api/profile"
    When I open the page "/profile.html"
    Then the profile name reads "Ada Lovelace"
    And the replay has no unmatched requests
