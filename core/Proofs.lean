import Lean
import Penny.Proofs.Guarantees
import Penny.Proofs.Secrets
import Penny.Proofs.Words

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
  Penny.consent_named
  Penny.button
  Penny.once
  Penny.no_repeat
  Penny.picked
  Penny.up_to_date
  Penny.last_word
  Penny.never_talks_over
  Penny.stops_talking
  Penny.secrets_kept
  Penny.asides_kept
  Penny.lines_kept
  Penny.mistakes_kept
  Penny.locks_hold

/-!
## The guarantees are about something

An agent that passed the check, and a conversation in which an act is started with a yes. Without the
yes it is not. And an agent with a secret, of which the model cannot tell which one of two it is.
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

def guarded : Agent :=
  { role := "You tell balances.", opening := "", fallback := "Sorry?"
    facts := [
      { name := "pin", about := "their PIN", how := .ask, secret := true },
      { name := "balance", about := "the balance", how := .run {}
        needs := [[[{ fact := "pin" }]]] }]
    can := ["balance"] }

def pin (digits : String) : Value := { data := digits, text := digits }

/-- One PIN in place of the other. -/
def exchanged : Disguise guarded where
  swap fact v :=
    if fact = "pin" then
      if v.data = "1234" then pin "4711" else if v.data = "4711" then pin "1234" else v
    else v
  plain fact v h := by
    split
    · rename_i same; subst same; simp [Agent.isSecret, Agent.find, guarded] at h
    · rfl
  same fact v w := by
    split
    · repeat' split
      all_goals simp_all [pin, eq_comm]
    · rfl
  limits f mem group hg way hw n hn v := by
    have : n = { fact := "pin" } := by
      rcases List.mem_cons.mp mem with rfl | mem
      · simp [Fact.allNeeds] at hg
      · rcases List.mem_cons.mp mem with rfl | mem
        · simp only [Fact.allNeeds, List.mem_singleton] at hg
          subst hg
          rw [List.mem_singleton.mp hw] at hn
          exact List.mem_singleton.mp hn
        · cases mem
    subst this
    simp only [Test.passes, ↓reduceIte]
    repeat' split
    all_goals simp_all [pin]

def knowing (digits : String) : State :=
  { known := [{ fact := "pin", value := pin digits, trust := .heard, since := 0 }] }

example : brief guarded (knowing "4711") = brief guarded (knowing "1234") :=
  secrets_kept exchanged (knowing "1234")

end Penny.Example
