import Render.Ir

/-!
# IR to TypeScript

Everything specific to TypeScript lives here and in `typescript/src/prelude.ts`, which supplies the
few operations whose Lean meaning differs from the obvious JavaScript operator.
-/

namespace Render.TypeScript
open Lean (Name Format format)
open Std.Format

def reserved : List String :=
  ["arguments", "await", "break", "case", "catch", "class", "const", "continue", "debugger",
   "default", "delete", "do", "else", "enum", "eval", "export", "extends", "false", "finally",
   "for", "function", "if", "implements", "import", "in", "instanceof", "interface", "let", "new",
   "null", "package", "private", "protected", "public", "return", "static", "super", "switch",
   "this", "throw", "true", "try", "typeof", "undefined", "var", "void", "while", "with", "yield"]

/-- The names of `prelude.ts`. -/
def preludeNames : List String :=
  ["div", "filterMap", "findSome", "has", "lower", "mapSome", "mod", "same", "split", "takeWhile", "toList", "trim",
   "unreachable", "withDefaults"]

/-- The name of a variable. It must not hide a function of the prelude either. -/
def ident (s : String) : String :=
  if reserved.contains s || preludeNames.contains s then s ++ "_" else s

structure Env where
  root : Name
  program : Program

abbrev P := ReaderM Env

private def parts (n : Name) : P (List String) := do
  return (n.replacePrefix (← read).root .anonymous).components.map fun c =>
    String.ofList ((c.toString (escape := false)).toList.filter fun c => c != '?' && c != '\'')

def typeName (n : Name) : P String := return String.join (← parts n)

/-- `Penny.Cond.holds` becomes `condHolds`. -/
def valueName (n : Name) : P String := do
  match ← parts n with
  | [] => return ""
  | p :: ps => return ident (String.join (p.decapitalize :: ps.map (·.capitalize)))

def declOf (n : Name) : P (Option Decl) :=
  return (← read).program.types.find? (·.name == n)

def isEnum (n : Name) : P Bool := return (← declOf n) matches some (.enum ..)

partial def ty (t : Ty) (atom := false) : P String := do
  match t with
  | .bool => return "boolean"
  | .nat | .int => return "number"
  | .str => return "string"
  | .unit => return "undefined"
  | .list a => return s!"readonly {← ty a true}[]" |> paren atom
  | .opt a => return s!"{← ty a} | null" |> paren atom
  | .pair a b => return s!"readonly [{← ty a}, {← ty b}]" |> paren atom
  | .fn args r =>
    let args ← args.mapM (ty ·)
    let args := (List.range args.length).zip args |>.map fun (i, a) => s!"a{i}: {a}"
    return s!"({", ".intercalate args}) => {← ty r}" |> paren atom
  | .named n => typeName n
where paren (b : Bool) (s : String) : String := if b then s!"({s})" else s

def quote (s : String) : String :=
  let body := s.toList.map fun c =>
    if c == '"' then "\\\"" else if c == '\\' then "\\\\" else if c == '\n' then "\\n"
    else if c == '\t' then "\\t" else c.toString
  "\"" ++ String.join body ++ "\""

private def templateText (s : String) : String :=
  (String.join (s.toList.map fun c =>
    if c == '`' then "\\`" else if c == '\\' then "\\\\"
    else if c == '\n' then "\\n" else c.toString)).replace "${" "\\${"

/-- Whether JavaScript's `===` agrees with Lean's equality at this type. -/
partial def primitiveEq : Ty → P Bool
  | .bool | .nat | .int | .str => return true
  | .opt a => primitiveEq a
  | .named n => do
    match ← declOf n with
    | some (.enum ..) => return true
    | some (.alias _ _ t) => primitiveEq t
    | _ => return false
  | _ => return false

/-- Nothing when the group fits on one line, a line break when it does not. -/
private def soft : Format := Format.align false

/-- Where the value of a statement goes. -/
inductive Sink
  | ret
  | assign (name : String)

/-- Everything a string concatenation is made of, left to right. -/
partial def chunks : Ex → List Ex
  | .op .strAppend [a, b] => chunks a ++ chunks b
  | .op .strOfNat [a] => [a]
  | .op .strOfInt [a] => [a]
  | e => [e]

private def delimited (open_ close : String) (pad : Format) (items : List Format) : Format :=
  if items.isEmpty then f!"{open_}{close}" else
  group (open_ ++ nest 2 (pad ++ joinSep items ("," ++ line)) ++ pad ++ close)

private def brackets := delimited "[" "]" soft
private def braces := delimited "{" "}" line
private def args := delimited "(" ")" soft

private def par (own min : Nat) (f : Format) : Format := if own < min then f!"({f})" else f

private def simple : Pat → Bool
  | .var _ | .any => true
  | _ => false

mutual

/-- An expression, in parentheses if it binds less tightly than `min`. -/
partial def ex (e : Ex) (min : Nat := 0) : P Format := do
  match e with
  | .var n => return ident n
  | .lit l => return lit l
  | .unit => return "undefined"
  | .none => return "null"
  | .some a => ex a min
  | .list es => return brackets (← es.mapM (ex ·))
  | .cons a b => return brackets [← ex a, ← spread b]
  | .pair a b => return brackets [← ex a, ← ex b]
  | .record _ fs => return braces (← props fs)
  | .update _ b fs => return braces (f!"...{← ex b 20}" :: (← props fs))
  | .ctor t c fs =>
    if ← isEnum t then return quote c
    return braces (f!"kind: {quote c}" :: (← props fs))
  | .field a n => return f!"{← ex a 20}.{n}"
  | .ref n => return ← valueName n
  | .call f es => return text (← valueName f) ++ args (← es.mapM (ex ·))
  | .apply f es => return (← ex f 20) ++ args (← es.mapM (ex ·))
  | .lam ps b r => return par 1 min (← lam ps b r)
  | .ite c a b =>
    return par 2 min <| group <| (← ex c 3) ++
      nest 2 (line ++ "? " ++ (← ex a 2) ++ line ++ ": " ++ (← ex b 2))
  | .op o es => op o es min
  | .bind .. | .cases .. => return "undefined /* statement in expression position */"

partial def lit : Lit → Format
  | .nat n => format n
  | .str s => quote s
  | .bool b => if b then "true" else "false"

partial def spread : Ex → P Format
  | .list es => return joinSep (← es.mapM (ex ·)) ", "
  | e => return f!"...{← ex e 2}"

partial def props (fs : List (String × Ex)) : P (List Format) :=
  fs.mapM fun (n, v) => do
    if let .var x := v then if ident x == n then return text n
    return f!"{n}: {← ex v}"

/-- Return types are written out where TypeScript would widen a literal `kind` to `string`. -/
partial def lam (ps : List (String × Ty)) (b : Ex) (r : Ty) : P Format := do
  let names := ", ".intercalate (ps.map fun (n, _) => ident n)
  let ret ← if ← widens r then pure s!": {← ty r}" else pure ""
  let head := f!"({names}){ret} => "
  if b.isStatement then
    return head ++ (← block (← stmts .ret b))
  match b with
  | .record .. | .update .. => return head ++ "(" ++ (← ex b) ++ ")"
  | .ctor t .. => if ← isEnum t then return head ++ (← ex b) else return head ++ "(" ++ (← ex b) ++ ")"
  | _ => return head ++ (← ex b 2)

partial def widens : Ty → P Bool
  | .named _ => return true
  | .opt t | .list t => widens t
  | .pair a b => return (← widens a) || (← widens b)
  | _ => return false

partial def op (o : Op) (es : List Ex) (min : Nat) : P Format := do
  let binary (p : Nat) (sym : String) (a b : Ex) : P Format := do
    return par p min (group ((← ex a p) ++ " " ++ sym ++ line ++ (← ex b (p + 1))))
  let method (l : Ex) (name : String) (as : List Ex) : P Format := do
    return (← ex l 20) ++ "." ++ name ++ args (← as.mapM (ex ·))
  let helper (name : String) (as : List Ex) : P Format := do
    return text name ++ args (← as.mapM (ex ·))
  match o, es with
  | .not, [.op (.eq t) [a, b]] => op (.ne t) [a, b] min
  | .not, [.op .optIsSome [a]] => op .optIsNone [a] min
  | .not, [.op .optIsNone [a]] => op .optIsSome [a] min
  | .not, [a] => return par 15 min f!"!{← ex a 15}"
  | .and, [a, b] => binary 5 "&&" a b
  | .or, [a, b] => binary 4 "||" a b
  | .eq t, [a, b] => if ← primitiveEq t then binary 9 "===" a b else helper "same" [a, b]
  | .ne t, [a, b] =>
    if ← primitiveEq t then binary 9 "!==" a b else return par 15 min f!"!{← helper "same" [a, b]}"
  | .lt, [a, b] => binary 10 "<" a b
  | .le, [a, b] => binary 10 "<=" a b
  | .add, [a, b] => binary 12 "+" a b
  | .intSub, [a, b] => binary 12 "-" a b
  | .mul, [a, b] => binary 13 "*" a b
  | .intNeg, [a] => return par 15 min f!"-{← ex a 16}"
  | .natToInt, [a] => ex a min
  | .sub, [a, b] => return f!"Math.max(0, {← ex a 12} - {← ex b 13})"
  | .div, _ => helper "div" es
  | .mod, _ => helper "mod" es
  | .min, _ => helper "Math.min" es
  | .max, _ => helper "Math.max" es
  | .strAppend, _ =>
    let cs := chunks (.op .strAppend es)
    let body ← cs.mapM fun
      | .lit (.str s) => return text (templateText s)
      | e => return f!"$\{{← ex e}}"
    return "`" ++ body.foldl (· ++ ·) nil ++ "`"
  | .strIsEmpty, [a] => return par 9 min f!"{← ex a 9} === \"\""
  | .strJoin, [l, s] => method l "join" [s]
  | .strSplit, _ => helper "split" es
  | .strContains, _ => helper "has" es
  | .strLower, _ => helper "lower" es
  | .strTrim, _ => helper "trim" es
  | .strOfNat, _ | .strOfInt, _ => helper "String" es
  | .listAppend, [a, b] => return brackets [← spread a, ← spread b]
  | .listIsEmpty, [a] => return par 9 min f!"{← ex a 20}.length === 0"
  | .listLength, [a] => return f!"{← ex a 20}.length"
  | .listMap, [l, f] => method l "map" [f]
  | .listFilter, [l, f] => method l "filter" [f]
  | .listFilterMap, _ => helper "filterMap" es
  | .listFlatMap, [l, f] => method l "flatMap" [f]
  | .listAny, [l, f] => method l "some" [f]
  | .listAll, [l, f] => method l "every" [f]
  | .listFind, [l, f] => return par 3 min f!"{← method l "find" [f]} ?? null"
  | .listFindSome, _ => helper "findSome" es
  | .listTakeWhile, _ => helper "takeWhile" es
  | .listContains, [l, a] => method l "includes" [a]
  | .listFoldl, [l, f, z] =>
    let t ← match f with
      | .lam ((_, t) :: _) _ _ => pure s!"<{← ty t}>"
      | _ => pure ""
    method l s!"reduce{t}" [f, z]
  | .listReverse, [l] => return f!"[...{← ex l 2}].reverse()"
  | .listHead, [l] => return par 3 min f!"{← ex l 20}[0] ?? null"
  | .listLast, [l] => return par 3 min f!"{← ex l 20}.at(-1) ?? null"
  | .listTake, [l, n] => method l "slice" [.lit (.nat 0), n]
  | .listDrop, [l, n] => method l "slice" [n]
  | .optIsSome, [a] => return par 9 min f!"{← ex a 9} !== null"
  | .optIsNone, [a] => return par 9 min f!"{← ex a 9} === null"
  | .optGetD, [a, b] | .optOr, [a, b] => return par 3 min f!"{← ex a 6} ?? {← ex b 6}"
  | .optMap, _ | .optBind, _ => helper "mapSome" es
  | .optToList, _ => helper "toList" es
  | .fst, [a] => return f!"{← ex a 20}[0]"
  | .snd, [a] => return f!"{← ex a 20}[1]"
  | _, _ => return text s!"undefined /* {repr o} */"

partial def block (body : List Format) : P Format :=
  return "{" ++ nest 2 (Format.line ++ joinSep body Format.line) ++ Format.line ++ "}"

partial def stmts (sink : Sink) (e : Ex) : P (List Format) := do
  match e with
  | .bind n t v b r =>
    -- `let (a, b) := v`
    if let .cases [(.var m, _)] [([.pair p q], body)] _ := b then
      if m == n && body.count n == 0 && simple p && simple q && !v.isStatement then
        return binds (← ex v) (.pair p q) ++ (← stmts sink body)
    let _ := r
    if v.isStatement then
      return f!"let {ident n}: {← ty t};" :: (← stmts (.assign n) v) ++ (← stmts sink b)
    let note ← if literal v then pure s!": {← ty t}" else pure ""
    return f!"const {ident n}{note} = {← ex v};" :: (← stmts sink b)
  | .ite c a b =>
    if !e.isStatement then
      let one ← sinkTo sink e
      unless (one.pretty 1000).length > 88 do return [one]
    let yes ← block (← stmts sink a)
    match sink with
    | .ret => return f!"if ({← ex c}) {yes}" :: (← stmts sink b)
    | .assign _ => return [f!"if ({← ex c}) {yes} else {← block (← stmts sink b)}"]
  | .cases ss as _ => cases sink ss as
  | e => return [← sinkTo sink e]
where
  literal : Ex → Bool
    | .ctor .. | .list .. | .none | .some _ | .ite .. | .record .. | .update .. | .pair .. | .cons .. => true
    | .op .listAppend _ => true
    | _ => false

partial def sinkTo (sink : Sink) (e : Ex) : P Format := do
  match sink with
  | .ret => return f!"return {← ex e};"
  | .assign n => return f!"{ident n} = {← ex e};"

/-- First match wins, so arms become an `if` chain, or a `switch` when no arm looks deeper than the
constructor. -/
partial def cases (sink : Sink) (ss : List (Ex × Ty)) (as : List (List Pat × Ex)) :
    P (List Format) := do
  let paths ← ss.mapM fun (s, _) => ex s 20
  if let [path] := paths then
    if as.length > 2 && as.all (fun (ps, _) => ps.all flat) then
      return ← switch sink path as
  let mut out := []
  let mut open_ := true
  for (ps, body) in as, i in [0:as.length] do
    let tests ← (paths.zip ps).flatMapM fun (x, p) => tests x p
    let binds := (paths.zip ps).flatMap fun (x, p) => binds x p
    let body := binds ++ (← stmts sink body)
    let last := i + 1 == as.length
    if tests.isEmpty || (last && implied (as.map (·.1))) then
      out := out ++ [(none, body)]
      open_ := false
    else
      out := out ++ [(some (joinSep tests " && "), body)]
  if open_ then out := out ++ [(none, [f!"return unreachable();"])]
  match sink with
  | .ret =>
    return (← out.mapM fun
      | (some t, body) => return [f!"if ({t}) {← block body}"]
      | (none, body) => return body).flatten
  | .assign _ =>
    let mut chain : Format := nil
    for (t, body) in out, i in [0:out.length] do
      let body := if t.isNone && open_ then [f!"unreachable();"] else body
      match t with
      | some t => chain := chain ++ (if i == 0 then "" else " else ") ++ f!"if ({t}) {← block body}"
      | none => if i == 0 then return body else chain := chain ++ f!" else {← block body}"
    return [chain]
where
  flat : Pat → Bool
    | .ctor _ _ fs => fs.all fun (_, p) => simple p
    | .any | .var _ => true
    | _ => false
  /-- The last arm needs no test when it is the only possibility left. -/
  implied : List (List Pat) → Bool
    | [[a], [b]] =>
      match a, b with
      | .none, .some p | .some p, .none => simple p
      | .nil, .cons p q | .cons p q, .nil => simple p && simple q
      | .lit (.bool a), .lit (.bool b) => a != b
      | _, _ => false
    | _ => false

partial def switch (sink : Sink) (path : Format) (as : List (List Pat × Ex)) : P (List Format) := do
  let isUnion ← as.anyM fun (ps, _) => do
    match ps with
    | [.ctor t ..] => return !(← isEnum t)
    | _ => return false
  let arms ← as.mapM fun (ps, body) => do
    let p := ps.headD .any
    let head := match p with
      | .ctor _ c _ => f!"case {quote c}:"
      | _ => "default:"
    let bs := binds path p
    let body ← stmts sink body
    let body := if sink matches .assign _ then body ++ [text "break;"] else body
    match bs ++ body with
    | [one] => if (one.pretty 1000).length < 80 then return head ++ nest 2 (Format.line ++ one)
               else return head ++ " " ++ (← block [one])
    | many => return head ++ " " ++ (← block many)
  let on := if isUnion then path ++ ".kind" else path
  return [f!"switch ({on}) " ++ (← block arms)]

partial def tests (x : Format) (p : Pat) : P (List Format) := do
  match p with
  | .any | .var _ => return []
  | .lit (.bool true) => return [x]
  | .lit (.bool false) => return [f!"!{x}"]
  | .lit l => return [f!"{x} === {lit l}"]
  | .succ p => return f!"{x} > 0" :: (← tests f!"({x} - 1)" p)
  | .none => return [f!"{x} === null"]
  | .some p => return f!"{x} !== null" :: (← tests x p)
  | .nil => return [f!"{x}.length === 0"]
  | .cons a b => return f!"{x}.length > 0" :: (← tests f!"{x}[0]!" a) ++ (← tests f!"{x}.slice(1)" b)
  | .pair a b => return (← tests f!"{x}[0]" a) ++ (← tests f!"{x}[1]" b)
  | .ctor t c fs =>
    if ← isEnum t then return [f!"{x} === {quote c}"]
    return f!"{x}.kind === {quote c}" :: (← fs.flatMapM fun (n, p) => tests f!"{x}.{n}" p)
  | .record _ fs => fs.flatMapM fun (n, p) => tests f!"{x}.{n}" p

/-- The declarations that take a matched value apart. -/
partial def binds (x : Format) : Pat → List Format
  | .var n => [f!"const {ident n} = {x};"]
  | .succ p => binds f!"{x} - 1" p
  | .some p => binds x p
  | .cons a b => binds f!"{x}[0]!" a ++ binds f!"{x}.slice(1)" b
  | .pair .any .any => []
  | .pair a b =>
    if simple a && simple b then
      [f!"const [{slot a}{if b matches .any then "" else ", " ++ slot b}] = {x};"]
    else binds f!"{x}[0]" a ++ binds f!"{x}[1]" b
  | .ctor _ _ fs | .record _ fs =>
    let vars := fs.filterMap fun
      | (f, .var n) => some (if ident n == f then f else s!"{f}: {ident n}")
      | _ => none
    if fs.all (simple ·.2) && vars.length > 1 then
      ["const { " ++ text (", ".intercalate vars) ++ f!" } = {x};"]
    else fs.flatMap fun (n, p) => binds f!"{x}.{n}" p
  | _ => []
where
  slot : Pat → String
    | .var n => ident n
    | _ => ""

end

def comment (doc : Option String) : List Format :=
  match doc with
  | none => []
  | some d =>
    match d.splitOn "\n" with
    | [one] => [f!"/** {one} */"]
    | many =>
      [text "/**"] ++ many.map (fun l => text (if l.isEmpty then " *" else " * " ++ l)) ++ [text " */"]

def lines (fs : List Format) : Format := joinSep fs Format.line

def field (f : Field) : P (List Format) :=
  return comment f.doc ++ [f!"readonly {f.name}: {← ty f.type};"]

/-- `makeX`, which fills in the defaults written in the Lean structure. -/
def maker (n : Name) (fs : List Field) : P (List Format) := do
  let withDefault := fs.filterMap fun f => f.default.map fun d => (f.name, d)
  if withDefault.isEmpty then return []
  let t ← typeName n
  let keys := " | ".intercalate (withDefault.map fun (k, _) => quote k)
  let defaults ← props withDefault
  return comment s!"Builds {t}, filling in the defaults of the core." ++
    [f!"export function make{t}(init: Init<{t}, {keys}>): {t} " ++
      (← block [f!"return withDefaults<{t}, {keys}>({braces defaults}, init);"])]

def decl (d : Decl) : P Format := do
  match d with
  | .alias n doc t => return lines (comment doc ++ [f!"export type {← typeName n} = {← ty t};"])
  | .enum n doc cs =>
    let name ← typeName n
    if cs.all (·.doc.isNone) then
      return lines (comment doc ++ [f!"export type {name} = {" | ".intercalate (cs.map (quote ·.name))};"])
    let cases := cs.map fun c => lines (comment c.doc ++ [f!"| {quote c.name}"])
    return lines (comment doc ++ [f!"export type {name} =" ++ nest 2 (line ++ joinSep cases line) ++ ";"])
  | .record n doc fs =>
    let body ← fs.flatMapM (field ·)
    let made ← maker n fs
    let main := lines (comment doc ++ [f!"export interface {← typeName n} " ++ (← block body)])
    return if made.isEmpty then main else main ++ line ++ line ++ lines made
  | .union n doc cs =>
    let cases ← cs.mapM fun c => do
      let fs ← c.fields.mapM fun f => return f!"readonly {f.name}: {← ty f.type}"
      let body := "{ " ++ joinSep (f!"readonly kind: {quote c.name}" :: fs) "; " ++ " }"
      return lines (comment c.doc ++ ["| " ++ body])
    return lines (comment doc ++
      [f!"export type {← typeName n} =" ++ nest 2 (line ++ joinSep cases line) ++ ";"])
  | .const n doc t e =>
    if e.isStatement then
      return lines (comment doc ++
        [f!"export const {← valueName n}: {← ty t} = (() => {← block (← stmts .ret e)})();"])
    return lines (comment doc ++ [f!"export const {← valueName n}: {← ty t} = {← ex e};"])
  | .func n doc ps r b =>
    let ps ← ps.mapM fun (x, t) => return f!"{ident x}: {← ty t}"
    return lines (comment doc ++
      [f!"export function {← valueName n}" ++ args ps ++ f!": {← ty r} " ++ (← block (← stmts .ret b))])

def occurs (needle hay : String) : Bool := (hay.splitOn needle).length > 1

/-- Names that would mean two things in the output. -/
def clashes (root : Name) (p : Program) : List String :=
  let env : Env := { root, program := p }
  let names := p.functions.map fun d => Id.run (valueName d.name env)
  names.filter fun n => 1 < (names.filter (· == n)).length

/-- The whole module. -/
def program (root : Name) (p : Program) (header : String) : String :=
  let env : Env := { root, program := p }
  let render (d : Decl) : String := (group (Id.run (decl d env))).pretty 100
  let body := "\n\n".intercalate ((p.types ++ p.functions).map render)
  let used := preludeNames.filter fun n => occurs (n ++ "(") body || occurs (n ++ "<") body
  let types := if occurs "Init<" body then "import type { Init } from \"./prelude.ts\";\n" else ""
  let imports := if used.isEmpty then "" else
    "import { " ++ ", ".intercalate used ++ " } from \"./prelude.ts\";\n"
  header ++ "\n" ++ imports ++ types ++ "\n" ++ body ++ "\n"

end Render.TypeScript
