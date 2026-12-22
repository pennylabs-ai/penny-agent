import Lean

/-!
# The wire format

`Wire` turns core values into the JSON that rendered languages use: `null` for a missing option, a
two-element array for a pair, a string for an enumeration, and an object with a `kind` for a union.
`deriving instance Wire for T` writes the instance, so the format follows the types.
-/

namespace Conformance
open Lean Elab Command Parser.Term

class Wire (α : Type) where
  wire : α → Json

export Wire (wire)

instance : Wire String := ⟨Json.str⟩
instance : Wire Bool := ⟨Json.bool⟩
instance : Wire Nat := ⟨fun n => (n : Json)⟩
instance : Wire Int := ⟨fun n => (n : Json)⟩
instance [Wire α] : Wire (Option α) := ⟨fun | some a => wire a | none => Json.null⟩
instance [Wire α] : Wire (List α) := ⟨fun l => Json.arr (l.map wire).toArray⟩
instance [Wire α] [Wire β] : Wire (α × β) := ⟨fun (a, b) => Json.arr #[wire a, wire b]⟩

/-- Derives `Wire` for a non-generic type of the core. -/
def deriveWire (names : Array Name) : CommandElabM Bool := do
  for name in names do
    let env ← getEnv
    let some (.inductInfo info) := env.find? name | return false
    let type := mkCIdent name
    if isStructure env name then
      let fields ← (getStructureFields env name).mapM fun f => do
        `(($(quote f.toString), wire (x.$(mkIdent f))))
      elabCommand (← `(instance : Wire $type := ⟨fun x => Json.mkObj [$fields,*]⟩))
    else
      let plain ← info.ctors.allM fun c => do
        let .ctorInfo ci ← getConstInfo c | return false
        return ci.numFields == 0
      let alts ← info.ctors.toArray.mapM fun c => do
        let .ctorInfo ci ← getConstInfo c | throwError "{c}"
        let names ← liftTermElabM <| Meta.forallTelescope ci.type fun xs _ =>
          xs.mapM fun x => return (← x.fvarId!.getUserName)
        let vars := names.map fun n => mkIdent (Name.mkSimple s!"{n}_")
        let kind := quote c.getString!
        if plain then `(matchAltExpr| | $(mkCIdent c) => Json.str $kind)
        else
          let fields ← (names.zip vars).mapM fun (n, v) => `(($(quote n.toString), wire $v))
          `(matchAltExpr| | $(mkCIdent c) $vars* => Json.mkObj ([("kind", Json.str $kind)] ++ [$fields,*]))
      elabCommand (← `(instance : Wire $type := ⟨fun x => match x with $alts:matchAlt*⟩))
  return true

initialize registerDerivingHandler ``Wire deriveWire

end Conformance
