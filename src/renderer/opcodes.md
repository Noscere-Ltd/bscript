# Opcode Reference

SVSCRIPT writes each opcode in camelCase without the `OP_` prefix, so `checkSigVerify` is OP_CHECKSIGVERIFY and `1add` is OP_1ADD. An integer such as `17` or `-2` pushes that number, and a hex literal such as `0x0102` pushes those bytes. Both compile to the smallest push that holds the value. There are no string literals. Stacks below are written bottom to top, with the top item on the right.

## Constants

| Opcode | Byte | Stack (before → after) | What it does |
|---|---|---|---|
| `false` | 0x00 | nothing → `0` | Pushes an empty item, which is the number 0 and false. |
| `true` | 0x51 | nothing → `1` | Pushes the number 1. |

`0` and `1` are the same as `false` and `true`. The integers 2 to 16 compile to OP_2 to OP_16 (0x52 to 0x60), and -1 compiles to OP_1NEGATE (0x4f). Any other integer compiles to a data push.

## Flow control

| Opcode | Byte | Stack (before → after) | What it does |
|---|---|---|---|
| `nop` | 0x61 | no change | Does nothing. |
| `if` | 0x63 | `x` → nothing | Runs the code up to the matching `else` or `endIf` only if x is true. |
| `notIf` | 0x64 | `x` → nothing | Runs the code up to the matching `else` or `endIf` only if x is false. |
| `else` | 0x67 | no change | Switches to the other branch of the innermost open `if`. Each `if` may have only one `else`. |
| `endIf` | 0x68 | no change | Closes the innermost open `if`. |
| `verify` | 0x69 | `x` → nothing | Fails the script unless x is true. |
| `return` | 0x6a | no change | Stops the script with an error when it runs. BSV ends the script and keeps the stack at OP_RETURN, but this interpreter always reports a failure so the debugger shows where it stopped. |

## Stack

| Opcode | Byte | Stack (before → after) | What it does |
|---|---|---|---|
| `2drop` | 0x6d | `a b` → nothing | Removes the top two items. |
| `2dup` | 0x6e | `a b` → `a b a b` | Copies the top two items. |
| `3dup` | 0x6f | `a b c` → `a b c a b c` | Copies the top three items. |
| `2over` | 0x70 | `a b c d` → `a b c d a b` | Copies the third and fourth items to the top. |
| `2rot` | 0x71 | `a b c d e f` → `c d e f a b` | Moves the fifth and sixth items to the top. |
| `2swap` | 0x72 | `a b c d` → `c d a b` | Swaps the top two pairs. |
| `ifDup` | 0x73 | `x` → `x x` or `x` | Copies the top item only if it is true. |
| `depth` | 0x74 | `...` → `... n` | Pushes the number of items on the stack. |
| `drop` | 0x75 | `x` → nothing | Removes the top item. |
| `dup` | 0x76 | `x` → `x x` | Copies the top item. |
| `nip` | 0x77 | `a b` → `b` | Removes the second item. |
| `over` | 0x78 | `a b` → `a b a` | Copies the second item to the top. |
| `pick` | 0x79 | `xn ... x0 n` → `xn ... x0 xn` | Copies the item n places below the top to the top. n is taken off the stack first, so `0 pick` is the same as `dup`. |
| `roll` | 0x7a | `xn ... x0 n` → `... x0 xn` | Moves the item n places below the top to the top. n is taken off the stack first, so `1 roll` is the same as `swap`. |
| `rot` | 0x7b | `a b c` → `b c a` | Moves the third item to the top. |
| `swap` | 0x7c | `a b` → `b a` | Swaps the top two items. |
| `tuck` | 0x7d | `a b` → `b a b` | Copies the top item below the second item. |

## Alt stack

| Opcode | Byte | Stack (before → after) | What it does |
|---|---|---|---|
| `toAltStack` | 0x6b | `x` → nothing | Moves the top item to the alt stack. |
| `fromAltStack` | 0x6c | nothing → `x` | Moves the top item of the alt stack back to the main stack. It fails if the alt stack is empty. |

## Byte strings (splice)

| Opcode | Byte | Stack (before → after) | What it does |
|---|---|---|---|
| `cat` | 0x7e | `a b` → `ab` | Joins two items, with a first. |
| `split` | 0x7f | `x n` → `left right` | Splits x after its first n bytes, so `0x010203 1 split` gives `0x01 0x0203`. n can be 0 up to the size of x. |
| `num2bin` | 0x80 | `x n` → `bytes` | Writes x as exactly n bytes, little-endian with the sign in the top bit of the last byte. n is the top item, and x is reduced to its minimal form first and must then fit in n bytes. |
| `bin2num` | 0x81 | `bytes` → `x` | Reads bytes as a number and stores it in minimal form. It accepts a non-minimal encoding, even at version 1. |
| `size` | 0x82 | `x` → `x n` | Pushes the length of x in bytes and keeps x. |

## Bitwise

| Opcode | Byte | Stack (before → after) | What it does |
|---|---|---|---|
| `invert` | 0x83 | `x` → `y` | Flips every bit of x. |
| `and` | 0x84 | `a b` → `y` | Combines a and b byte by byte with AND. Both must be the same length, and a number counts as its minimal bytes, so `0 1 and` fails. |
| `or` | 0x85 | `a b` → `y` | Combines a and b byte by byte with OR. Both must be the same length. |
| `xor` | 0x86 | `a b` → `y` | Combines a and b byte by byte with XOR. Both must be the same length. |
| `lShift` | 0x98 | `x n` → `y` | Shifts the bits of x left by n, toward the first byte, so `0x0080 1 lShift` gives `0x0100`. The result keeps the length of x, and bits shifted out are lost. |
| `rShift` | 0x99 | `x n` → `y` | Shifts the bits of x right by n, toward the last byte, so `0x0100 1 rShift` gives `0x0080`. The result keeps the length of x, and bits shifted out are lost. |

## Arithmetic

| Opcode | Byte | Stack (before → after) | What it does |
|---|---|---|---|
| `1add` | 0x8b | `a` → `a+1` | Adds 1. |
| `1sub` | 0x8c | `a` → `a-1` | Subtracts 1. |
| `2mul` | 0x8d | `a` → `a*2` | Doubles a. |
| `2div` | 0x8e | `a` → `a/2` | Halves a, rounding toward zero, so `-5 2div` gives -2. |
| `negate` | 0x8f | `a` → `-a` | Flips the sign. |
| `abs` | 0x90 | `a` → `y` | Pushes the absolute value. |
| `not` | 0x91 | `a` → `y` | Pushes 1 if a is 0, otherwise 0. |
| `0notEqual` | 0x92 | `a` → `y` | Pushes 0 if a is 0, otherwise 1. |
| `add` | 0x93 | `a b` → `a+b` | Adds two numbers. |
| `sub` | 0x94 | `a b` → `a-b` | Subtracts the top item from the one below it, so `10 3 sub` gives 7. |
| `mul` | 0x95 | `a b` → `a*b` | Multiplies two numbers. |
| `div` | 0x96 | `a b` → `a/b` | Divides a by the top item b, rounding toward zero, so `-7 2 div` gives -3. It fails if b is 0. |
| `mod` | 0x97 | `a b` → `y` | Pushes the remainder of a divided by the top item b. The result takes the sign of a, so `-7 3 mod` gives -1, and it fails if b is 0. |
| `min` | 0xa3 | `a b` → `y` | Pushes the smaller number. |
| `max` | 0xa4 | `a b` → `y` | Pushes the larger number. |

## Comparison and logic

| Opcode | Byte | Stack (before → after) | What it does |
|---|---|---|---|
| `equal` | 0x87 | `a b` → `y` | Pushes 1 if a and b are the same bytes, otherwise 0. A number counts as its minimal bytes, so `5 0x05 equal` is 1 and `1 0x0100 equal` is 0. |
| `equalVerify` | 0x88 | `a b` → nothing | Runs `equal` then `verify`. |
| `booland` | 0x9a | `a b` → `y` | Pushes 1 if both numbers are not 0, otherwise 0. |
| `boolor` | 0x9b | `a b` → `y` | Pushes 1 if either number is not 0, otherwise 0. |
| `numEqual` | 0x9c | `a b` → `y` | Pushes 1 if a and b are equal as numbers, otherwise 0. |
| `numEqualVerify` | 0x9d | `a b` → nothing | Runs `numEqual` then `verify`. |
| `numNotEqual` | 0x9e | `a b` → `y` | Pushes 1 if a and b are not equal as numbers, otherwise 0. |
| `lessThan` | 0x9f | `a b` → `y` | Pushes 1 if a is less than the top item b, so `3 5 lessThan` gives 1. |
| `greaterThan` | 0xa0 | `a b` → `y` | Pushes 1 if a is greater than the top item b. |
| `lessThanOrEqual` | 0xa1 | `a b` → `y` | Pushes 1 if a is less than or equal to the top item b. |
| `greaterThanOrEqual` | 0xa2 | `a b` → `y` | Pushes 1 if a is greater than or equal to the top item b. |
| `within` | 0xa5 | `x min max` → `y` | Pushes 1 if x is at least min and less than max. min is inclusive and max is exclusive, so `10 1 10 within` gives 0. |

## Hashing

A number is hashed as its minimal bytes, so `0 sha256` hashes the empty string.

| Opcode | Byte | Stack (before → after) | What it does |
|---|---|---|---|
| `ripemd160` | 0xa6 | `x` → `h` | Pushes the 20-byte RIPEMD-160 hash of x. |
| `sha1` | 0xa7 | `x` → `h` | Pushes the 20-byte SHA-1 hash of x. |
| `sha256` | 0xa8 | `x` → `h` | Pushes the 32-byte SHA-256 hash of x. |
| `hash160` | 0xa9 | `x` → `h` | Pushes RIPEMD-160 of SHA-256 of x, 20 bytes. |
| `hash256` | 0xaa | `x` → `h` | Pushes SHA-256 of SHA-256 of x, 32 bytes. |

## Signatures

By default the signature opcodes are simulated. Any non-empty signature passes, an empty signature gives 0, and the public keys are not checked. With **Settings > Signature Verification** on, they check each signature against the transaction context, and fail with an error if no context is set. A real check at version 1 also requires low-S signatures.

| Opcode | Byte | Stack (before → after) | What it does |
|---|---|---|---|
| `codeSeparator` | 0xab | no change | Marks a point in the script. With signature verification on and a transaction context, a signature checked after it covers only the script after this point, and otherwise it does nothing. |
| `checkSig` | 0xac | `sig pubKey` → `y` | Pushes 1 if sig is a valid signature by pubKey, otherwise 0. Simulated by default, where any non-empty sig gives 1. |
| `checkSigVerify` | 0xad | `sig pubKey` → nothing | Runs `checkSig` then `verify`. |
| `checkMultiSig` | 0xae | `dummy sig1 ... sigM m key1 ... keyN n` → `y` | Pushes 1 if the m signatures are valid for the n keys, otherwise 0. It also removes one extra item below the signatures, which must be empty at version 1 (NULLDUMMY). Simulated by default, where it gives 1 if every signature is non-empty. |
| `checkMultiSigVerify` | 0xaf | `dummy sig1 ... sigM m key1 ... keyN n` → nothing | Runs `checkMultiSig` then `verify`. |

## Chronicle

The Chronicle upgrade added these opcodes to BSV.

| Opcode | Byte | Stack (before → after) | What it does |
|---|---|---|---|
| `ver` | 0x62 | nothing → `v` | Pushes the transaction version from Settings as 4 little-endian bytes, so version 2 gives `0x02000000`. |
| `verIf` | 0x65 | `x` → nothing | Runs the code up to the matching `else` or `endIf` only if x is the same 4 bytes that `ver` pushes. The number `2` is one byte and never matches, so write `0x02000000`. |
| `verNotIf` | 0x66 | `x` → nothing | Runs the code up to the matching `else` or `endIf` only if x is not the same 4 bytes that `ver` pushes. |
| `substr` | 0xb3 | `x offset length` → `y` | Pushes length bytes of x starting at byte offset. offset must be less than the size of x, so it fails on an empty item even with a length of 0. |
| `left` | 0xb4 | `x n` → `y` | Pushes the first n bytes of x. |
| `right` | 0xb5 | `x n` → `y` | Pushes the last n bytes of x. |
| `lShiftNum` | 0xb6 | `x n` → `y` | Multiplies the number x by 2 to the power n. Unlike `lShift`, it works on the number value and the result grows as needed. |
| `rShiftNum` | 0xb7 | `x n` → `y` | Divides the number x by 2 to the power n, rounding toward zero, so `-7 1 rShiftNum` gives -3. Unlike `rShift`, it works on the number value, not the bytes. |

## Covenant

| Opcode | Byte | Stack (before → after) | What it does |
|---|---|---|---|
| `checkPreimage` | none | `preimage` → `preimage` | Not a real opcode. It compiles to the 428-byte OP_PUSH_TX binding, which fails unless the preimage on top of the stack belongs to the transaction being spent. In the debugger it checks only when a sighash or transaction context is set, and does nothing otherwise. |

## Notes

- An item is false if every byte is zero, and a last byte of 0x80 (negative zero) also counts as zero. The empty item is false. Any other value is true.
- Numbers are little-endian sign-magnitude and can be any size. At version 1, an item read as a number must be minimally encoded or the opcode fails. Version 2 and above accept any encoding.
- A script passes when it ends with no open `if` block, a non-empty stack and a true top item. At version 1, exactly one item may remain (clean stack).
- There are no BTC limits. Items can be any size, a script can run any number of opcodes, and `checkMultiSig` has no 20-key limit.
- A name not listed here, such as `checkLockTimeVerify`, is an unknown opcode and fails.
