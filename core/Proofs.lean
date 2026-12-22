import Lean
import Penny.Proofs.Guarantees
import Penny.Proofs.Secrets

/-!
# Nothing is taken on trust

Building this file proves the guarantees, and fails if any of them rests on more than Lean's three
standard axioms: no `sorry`, no `native_decide`, no axiom of ours.
-/

open Lean Elab Command

def standard : List Name := [``propext, ``Classical.choice, ``Quot.sound]

elab "guaranteed " names:ident+ : command => do
  for name in names do
    let theorem_ ← liftCoreM <| realizeGlobalConstNoOverload name
    let others := (← liftCoreM <| collectAxioms theorem_).filter fun x => !standard.contains x
    unless others.isEmpty do
      throwErrorAt name "{theorem_} rests on {others.toList}"

guaranteed
  Penny.step_changes
  Penny.gate
  Penny.consent
  Penny.button
  Penny.once
  Penny.no_repeat
  Penny.picked
  Penny.look_inputs
  Penny.never_talks_over
  Penny.Checked.named
  Penny.secrets_kept
  Penny.asides_kept
  Penny.lines_kept
  Penny.locks_hold

/-!
## The guarantees are about something

An agent that passed the check, and a conversation in which an act is started with a yes. Without the
yes it is not.
-/

namespace Penny.Example

def agent : Agent :=
  { role := "You book tables.", opening := "", fallback := "Sorry?"
    facts := [
      { name := "guests", about := "how many", how := .ask },
      { name := "agreed", about := "they agree",
        how := .confirm [.words "A table for ", .value ["guests"], .words "?"] false
        needs := [[[{ fact := "guests" }]]] },
      { name := "book", about := "books a table", how := .run { act := true }
        needs := [[[{ fact := "guests" }]], [[{ fact := "agreed" }]]] }]
    can := ["book"] }

def four : Value := { data := "4", text := "four", number := some 40000 }

/-- They ask for a table for four, hear the question, and reply. The reply is read as `reading`. -/
def conversation (reading : Reading) : List (Time × Event) :=
  [.said "A table for four, please." "a table for four please" none,
   .noted 2 { facts := [{ fact := "guests", value := four, quote := "four" }], want := some "book" },
   .thought 2, .heard 3, .said "Go on then." "go on then" none, .read 5 reading,
   .noted 5 {}, .thought 5].map fun e => (0, e)

def started (reading : Reading) : List (String × List String) :=
  (play agent (conversation reading)).2.filterMap fun
    | .did (.run _ fact inputs) => some (fact, inputs.map fun i => i.value.text)
    | _ => none

#guard agent.problems == []
#guard started .yes == [("book", ["four", "yes"])]
#guard started .other == []
#guard started .no == []

end Penny.Example
