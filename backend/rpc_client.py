"""
Lightweight Solana JSON-RPC Client (`backend/rpc_client.py`)
Built on `httpx` + `solders` (base64 + base58) for zero third-party dependency conflicts
on Python 3.12+. Supports `getAccountInfo`, `getBalance`, `getLatestBlockhash`,
`getMinimumBalanceForRentExemption`, `requestAirdrop`, `sendTransaction`, and
`confirmTransaction`.
"""

from __future__ import annotations

import base64
import time
from typing import Any, Dict, List, Optional

import httpx
from solders.hash import Hash
from solders. instruction import Instruction
from solders.keypair import Keypair
from solders.message import Message
from solders.pubkey import Pubkey
from solders.transaction import Transaction, VersionedTransaction


class SolanaRpcError(RuntimeError):
    def __init__(self, message: str, raw_error: Any = None) -> None:
        super().__init__(message)
        self.raw_error = raw_error


class SolanaRpcClient:
    def __init__(self, rpc_url: str = "https://api.devnet.solana.com", timeout: float = 30.0) -> None:
        self.rpc_url = rpc_url
        self.timeout = timeout

    def _call(self, method: str, params: Optional[List[Any]] = None) -> Any:
        payload = {
            "jsonrpc": "2.0",
            "id": 1,
            "method": method,
            "params": params or [],
        }
        with httpx.Client(timeout=self.timeout) as client:
            resp = client.post(self.rpc_url, json=payload)
            resp.raise_for_status()
            body = resp.json()
        if "error" in body and body["error"]:
            err = body["error"]
            raise SolanaRpcError(f"RPC {method} error: {err}", raw_error=err)
        return body.get("result")

    def get_balance(self, pubkey: Pubkey, commitment: str = "confirmed") -> int:
        res = self._call("getBalance", [str(pubkey), {"commitment": commitment}])
        return int(res["value"])

    def get_minimum_balance_for_rent_exemption(self, data_len: int, commitment: str = "confirmed") -> int:
        res = self._call("getMinimumBalanceForRentExemption", [data_len, {"commitment": commitment}])
        return int(res)

    def get_latest_blockhash(self, commitment: str = "confirmed") -> Hash:
        res = self._call("getLatestBlockhash", [{"commitment": commitment}])
        bh_str = res["value"]["blockhash"]
        return Hash.from_string(bh_str)

    def get_account_data(self, pubkey: Pubkey, commitment: str = "confirmed") -> Optional[bytes]:
        res = self._call(
            "getAccountInfo",
            [str(pubkey), {"encoding": "base64", "commitment": commitment}],
        )
        val = res.get("value") if isinstance(res, dict) else None
        if not val or "data" not in val:
            return None
        b64_data = val["data"][0]
        if not b64_data:
            return None
        return base64.b64decode(b64_data)

    def request_airdrop(self, pubkey: Pubkey, lamports: int = 1_000_000_000) -> str:
        sig = self._call("requestAirdrop", [str(pubkey), lamports, {"commitment": "confirmed"}])
        return str(sig)

    def send_raw_transaction(
        self,
        tx_bytes: bytes,
        skip_preflight: bool = False,
        preflight_commitment: str = "confirmed",
    ) -> str:
        b64_tx = base64.b64encode(tx_bytes).decode("ascii")
        sig = self._call(
            "sendTransaction",
            [
                b64_tx,
                {
                    "encoding": "base64",
                    "skipPreflight": skip_preflight,
                    "preflightCommitment": preflight_commitment,
                },
            ],
        )
        return str(sig)

    def confirm_transaction(self, signature: str, timeout_secs: float = 35.0) -> bool:
        deadline = time.time() + timeout_secs
        while time.time() < deadline:
            res = self._call(
                "getSignatureStatuses",
                [[signature], {"searchTransactionHistory": True}],
            )
            statuses = res.get("value", []) if isinstance(res, dict) else []
            st = statuses[0] if statuses else None
            if st is not None:
                if st.get("err") is not None:
                    raise SolanaRpcError(f"Transaction {signature} failed on-chain: {st['err']}", raw_error=st["err"])
                conf_status = st.get("confirmationStatus")
                if conf_status in ("confirmed", "finalized"):
                    return True
            time.sleep(1.0)
        raise SolanaRpcError(f"Timed out waiting for transaction confirmation: {signature}")

    def send_and_confirm_instructions(
        self,
        instructions: List[Instruction],
        signers: List[Keypair],
    ) -> str:
        payer = signers[0].pubkey()
        bh = self.get_latest_blockhash(commitment="confirmed")
        msg = Message.new_with_blockhash(instructions, payer, bh)
        tx = Transaction(signers, msg, bh)
        sig = self.send_raw_transaction(bytes(tx), skip_preflight=False, preflight_commitment="confirmed")
        self.confirm_transaction(sig)
        return sig
