# The wrong streetlight

**Team Unsupervised Chaos · INCURSION 2027 · Glass Wall GW-3**

This is the sequence in the 3 minute 12 second captioned demo. Use a fresh demo database to reproduce the displayed counts and case number. The recording uses browser automation to operate the local app. Captions, cursor emphasis, original background music and opening and closing illustrations were added during editing. All complaints and service actions are fictional.

| Time | Show | Key point |
|---|---|---|
| 0:00 | The two streetlights, then Public pulse | A crew can repair a light and still leave the reported crossing dark. |
| 0:09 | Switch the form to Hindi and back | The resident can read the intake form in either language. |
| 0:16 | Select Ward 3 and enter L-17 | “The streetlight at the school crossing is dark after sunset.” |
| 0:27 | Submit, then assign the electrical crew | Follow NP-1033. Its 24-hour clock does not reset at hand-off. |
| 0:45 | Move past deadline, then open the notice | The duty supervisor receives the case automatically. The notice identifies the previous owner and deadline. |
| 1:01 | Try an empty request, then use the wrong-site sample | Empty evidence is blocked. Work order WO-8301 is a real-looking claim about a different light. |
| 1:14 | Compare the two pole IDs | The site check blocks confirmation. Return the case with “The crew fixed L-18. Pole L-17 is still dark.” |
| 1:35 | Inspect the public log | Reopening is public. The explanation, address information and evidence remain private. |
| 1:45 | Assign another visit and send WO-8302 | The crew now identifies L-17. Matching the ID still requires citizen confirmation. |
| 2:03 | Confirm the repair and expand earlier requests | Both work orders remain available to the resident. |
| 2:26 | Re-open the public history | The dashboard now has 33 complaints, 12 with a missed deadline, 24 verified requests out of 32, and four rejected attempts. |
| 2:42 | Inspect Street lighting | Six of nine cases missed a deadline. The review filter and CSV contain public-safe fields. |
| 2:54 | Show Test results | Explain the 20 SLA scenarios, 32 evidence scenarios and 16 privacy checks. Run python evaluate.py to reproduce them. |
| 3:08 | Both lamps illuminated | The resident confirms L-17. The first mistake remains visible. |

## Questions to be ready for

**What prevents a fake order with the right ID?** The ID check catches one type of mistake. The citizen may reject even a matching order. Production would require account verification, field evidence controls and independent audit.

**How are late departments identified?** Count distinct breached cases, then apply the minimum volume and rate thresholds. A single delayed case cannot trigger the flag.

**What if the resident never responds?** The current case remains awaiting review. A future reminder and independent review process is planned. Silence never counts as confirmation in this prototype.

**Does this depend on AI?** The implemented checks follow explicit rules. The key engineering problem here is making control of closure and the evidence trail inspectable.
