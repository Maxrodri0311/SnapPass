use anchor_lang::prelude::*;
use anchor_lang::solana_program::hash::hash;
use anchor_spl::token::{self, Mint, Token, TokenAccount, Transfer};

// Deployed Program ID on Solana Devnet (via beta.solpg.io)
declare_id!("9Zg8VjTxxAUHJycmZsJt27krSgPySbEuPn5habnnu8wv");

#[program]
pub mod snappass {
    use super::*;

    /// 0. Initializes the global ProtocolConfig singleton PDA and the SPL Token Vault PDA.
    /// Pins the canonical `usdc_mint` and `vault_bump` to prevent fake-mint or vault-substitution attacks.
    pub fn initialize_protocol(ctx: Context<InitializeProtocol>) -> Result<()> {
        let cfg = &mut ctx.accounts.config;
        cfg.admin = ctx.accounts.admin.key();
        cfg.usdc_mint = ctx.accounts.usdc_mint.key();
        cfg.vault_bump = ctx.bumps.vault_token_account;
        cfg.bump = ctx.bumps.config;

        emit!(ProtocolInitialized {
            admin: cfg.admin,
            usdc_mint: cfg.usdc_mint,
            vault: ctx.accounts.vault_token_account.key(),
        });
        Ok(())
    }

    /// 1. Publishes a modular software license tier or micro-subscription plan (`MerchantPlan` PDA).
    pub fn create_plan(
        ctx: Context<CreatePlan>,
        plan_id: String,
        tier: String,
        feature_tag: String,
        price_usdc: u64,
        duration_secs: i64,
    ) -> Result<()> {
        require!(
            !plan_id.is_empty() && plan_id.len() <= 32,
            SnapPassError::InvalidPlanIdLength
        );
        require!(
            !tier.is_empty() && tier.len() <= 16,
            SnapPassError::InvalidTierLength
        );
        require!(
            !feature_tag.is_empty() && feature_tag.len() <= 32,
            SnapPassError::InvalidFeatureTagLength
        );
        require!(price_usdc > 0, SnapPassError::InvalidAmount);
        require!(duration_secs > 0, SnapPassError::InvalidDuration);
        require!(
            ctx.accounts.treasury.mint == ctx.accounts.config.usdc_mint,
            SnapPassError::InvalidUsdcMint
        );

        let plan = &mut ctx.accounts.plan;
        plan.merchant = ctx.accounts.merchant.key();
        plan.treasury = ctx.accounts.treasury.key();
        plan.plan_id = plan_id.clone();
        plan.tier = tier.clone();
        plan.feature_tag = feature_tag.clone();
        plan.price_usdc = price_usdc;
        plan.duration_secs = duration_secs;
        plan.active = true;
        plan.bump = ctx.bumps.plan;

        emit!(PlanCreated {
            merchant: plan.merchant,
            treasury: plan.treasury,
            plan_id,
            tier,
            feature_tag,
            price_usdc,
            duration_secs,
        });
        Ok(())
    }

    /// 2. Creates a prepaid on-chain `VoucherAccount` PDA backed 1:1 by Mock-USDC escrowed in the program vault.
    pub fn create_voucher(
        ctx: Context<CreateVoucher>,
        voucher_hash: [u8; 32],
        amount: u64,
        expires_at: i64,
    ) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        require!(amount > 0, SnapPassError::InvalidAmount);
        require!(expires_at > now, SnapPassError::InvalidExpiration);

        let cfg = &ctx.accounts.config;
        require!(
            ctx.accounts.usdc_mint.key() == cfg.usdc_mint,
            SnapPassError::InvalidUsdcMint
        );
        require!(
            ctx.accounts.issuer_token_account.mint == cfg.usdc_mint,
            SnapPassError::InvalidUsdcMint
        );
        require!(
            ctx.accounts.vault_token_account.mint == cfg.usdc_mint,
            SnapPassError::InvalidUsdcMint
        );

        // Transfer Mock-USDC from issuer into the protocol's pinned Vault PDA
        let cpi_accounts = Transfer {
            from: ctx.accounts.issuer_token_account.to_account_info(),
            to: ctx.accounts.vault_token_account.to_account_info(),
            authority: ctx.accounts.issuer.to_account_info(),
        };
        let cpi_ctx = CpiContext::new(ctx.accounts.token_program.to_account_info(), cpi_accounts);
        token::transfer(cpi_ctx, amount)?;

        let voucher = &mut ctx.accounts.voucher;
        voucher.issuer = ctx.accounts.issuer.key();
        voucher.amount = amount;
        voucher.voucher_hash = voucher_hash;
        voucher.is_claimed = false;
        voucher.expires_at = expires_at;
        voucher.bump = ctx.bumps.voucher;

        emit!(VoucherCreated {
            issuer: voucher.issuer,
            voucher_hash,
            amount,
            expires_at,
        });
        Ok(())
    }

    /// 3. Gasless-compatible instruction: Redeems a prepaid voucher via its preimage `secret_code`
    /// and credits a scoped `TempCardAccount` PDA with an enforced `spending_limit` and TTL.
    pub fn claim_voucher_to_card(
        ctx: Context<ClaimVoucherToCard>,
        voucher_hash: [u8; 32],
        secret_code: String,
        spending_limit: u64,
        card_ttl_secs: i64,
    ) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let voucher = &mut ctx.accounts.voucher;

        require!(!voucher.is_claimed, SnapPassError::VoucherAlreadyClaimed);
        require!(now <= voucher.expires_at, SnapPassError::VoucherExpired);
        require!(spending_limit > 0, SnapPassError::InvalidAmount);
        require!(card_ttl_secs > 0, SnapPassError::InvalidDuration);

        // Verify SHA-256 preimage of secret_code matches both instruction arg and stored voucher_hash
        let computed_hash = hash(secret_code.as_bytes()).to_bytes();
        require!(
            computed_hash == voucher_hash && computed_hash == voucher.voucher_hash,
            SnapPassError::InvalidSecretCode
        );

        // Mark voucher as claimed before modifying card state (CEI pattern)
        voucher.is_claimed = true;

        let card = &mut ctx.accounts.card;
        if card.owner != Pubkey::default() {
            require!(
                card.owner == ctx.accounts.owner.key(),
                SnapPassError::UnauthorizedCardOwner
            );
        }

        let new_balance = card
            .balance
            .checked_add(voucher.amount)
            .ok_or(SnapPassError::MathOverflow)?;
        let new_expires_at = now
            .checked_add(card_ttl_secs)
            .ok_or(SnapPassError::MathOverflow)?;

        card.owner = ctx.accounts.owner.key();
        card.balance = new_balance;
        card.spending_limit = spending_limit;
        card.expires_at = new_expires_at;
        card.is_active = true;
        card.bump = ctx.bumps.card;

        emit!(VoucherClaimed {
            voucher_hash,
            owner: card.owner,
            amount: voucher.amount,
            new_balance: card.balance,
            spending_limit: card.spending_limit,
            expires_at: card.expires_at,
        });
        Ok(())
    }

    /// 4. Gasless-compatible instruction: Spends from an active `TempCardAccount` within its
    /// `spending_limit` and `expires_at` guardrails, settles Mock-USDC from the Vault PDA to the
    /// merchant's treasury, and mints/extends an auditable `EntitlementPass` PDA.
    pub fn unlock_plan(
        ctx: Context<UnlockPlan>,
        plan_id: String,
        receipt_hash: [u8; 32],
    ) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let cfg = &ctx.accounts.config;
        let card = &mut ctx.accounts.card;
        let plan = &ctx.accounts.plan;

        require!(
            ctx.accounts.usdc_mint.key() == cfg.usdc_mint,
            SnapPassError::InvalidUsdcMint
        );
        require!(
            ctx.accounts.vault_token_account.mint == cfg.usdc_mint,
            SnapPassError::InvalidUsdcMint
        );
        require!(
            ctx.accounts.merchant_treasury_token.key() == plan.treasury,
            SnapPassError::InvalidTreasuryAccount
        );
        require!(
            ctx.accounts.merchant_treasury_token.mint == cfg.usdc_mint,
            SnapPassError::InvalidUsdcMint
        );

        require!(card.is_active, SnapPassError::CardInactive);
        require!(
            card.owner == ctx.accounts.owner.key(),
            SnapPassError::UnauthorizedCardOwner
        );
        require!(now <= card.expires_at, SnapPassError::CardExpired);

        require!(plan.active, SnapPassError::PlanInactive);
        require!(plan.plan_id == plan_id, SnapPassError::InvalidPlanIdLength);

        // Enforce per-transaction guardrail (protects both human users and autonomous AI agents)
        require!(
            plan.price_usdc <= card.spending_limit,
            SnapPassError::ExceedsSpendingLimit
        );
        require!(
            card.balance >= plan.price_usdc,
            SnapPassError::InsufficientCardBalance
        );

        // Debit virtual card balance using checked arithmetic
        card.balance = card
            .balance
            .checked_sub(plan.price_usdc)
            .ok_or(SnapPassError::MathUnderflow)?;

        // Settle Mock-USDC from Vault PDA to Merchant Treasury signed by ProtocolConfig PDA
        let config_seeds: &[&[u8]] = &[b"config", &[cfg.bump]];
        let signer_seeds = &[config_seeds];
        let cpi_accounts = Transfer {
            from: ctx.accounts.vault_token_account.to_account_info(),
            to: ctx.accounts.merchant_treasury_token.to_account_info(),
            authority: ctx.accounts.config.to_account_info(),
        };
        let cpi_ctx = CpiContext::new_with_signer(
            ctx.accounts.token_program.to_account_info(),
            cpi_accounts,
            signer_seeds,
        );
        token::transfer(cpi_ctx, plan.price_usdc)?;

        // Mint or extend the deterministic EntitlementPass PDA
        let entitlement = &mut ctx.accounts.entitlement;
        let base_time = if entitlement.active && entitlement.expires_at > now {
            entitlement.expires_at
        } else {
            now
        };
        let new_expires_at = base_time
            .checked_add(plan.duration_secs)
            .ok_or(SnapPassError::MathOverflow)?;

        entitlement.payer_wallet = ctx.accounts.owner.key();
        entitlement.merchant = plan.merchant;
        entitlement.plan_id = plan.plan_id.clone();
        entitlement.tier = plan.tier.clone();
        entitlement.feature_tag = plan.feature_tag.clone();
        entitlement.expires_at = new_expires_at;
        entitlement.active = true;
        entitlement.receipt_hash = receipt_hash;
        entitlement.bump = ctx.bumps.entitlement;

        emit!(EntitlementGranted {
            payer_wallet: entitlement.payer_wallet,
            merchant: entitlement.merchant,
            plan_id: entitlement.plan_id.clone(),
            feature_tag: entitlement.feature_tag.clone(),
            price_paid: plan.price_usdc,
            expires_at: entitlement.expires_at,
            receipt_hash,
        });
        Ok(())
    }

    /// 5. Gasless-compatible instruction: Freezes/closes an active `TempCardAccount` and refunds
    /// any remaining Mock-USDC balance from the Vault PDA to the owner-authorized destination token account.
    pub fn close_card(ctx: Context<CloseCard>) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let cfg = &ctx.accounts.config;
        let card = &mut ctx.accounts.card;

        require!(card.is_active, SnapPassError::CardInactive);
        require!(
            card.owner == ctx.accounts.owner.key(),
            SnapPassError::UnauthorizedCardOwner
        );
        require!(
            ctx.accounts.vault_token_account.mint == cfg.usdc_mint,
            SnapPassError::InvalidUsdcMint
        );
        require!(
            ctx.accounts.refund_token_account.mint == cfg.usdc_mint,
            SnapPassError::InvalidUsdcMint
        );

        let refund_amount = card.balance;
        card.balance = 0;
        card.is_active = false;
        card.expires_at = now;

        if refund_amount > 0 {
            let config_seeds: &[&[u8]] = &[b"config", &[cfg.bump]];
            let signer_seeds = &[config_seeds];
            let cpi_accounts = Transfer {
                from: ctx.accounts.vault_token_account.to_account_info(),
                to: ctx.accounts.refund_token_account.to_account_info(),
                authority: ctx.accounts.config.to_account_info(),
            };
            let cpi_ctx = CpiContext::new_with_signer(
                ctx.accounts.token_program.to_account_info(),
                cpi_accounts,
                signer_seeds,
            );
            token::transfer(cpi_ctx, refund_amount)?;
        }

        emit!(CardClosed {
            owner: card.owner,
            refund_destination: ctx.accounts.refund_token_account.key(),
            refunded_amount: refund_amount,
            timestamp: now,
        });
        Ok(())
    }
}

// ============================================================================
// Account Validation Contexts
// ============================================================================

#[derive(Accounts)]
pub struct InitializeProtocol<'info> {
    #[account(mut)]
    pub admin: Signer<'info>,

    #[account(
        init,
        payer = admin,
        space = ProtocolConfig::SPACE,
        seeds = [b"config"],
        bump
    )]
    pub config: Account<'info, ProtocolConfig>,

    pub usdc_mint: Account<'info, Mint>,

    #[account(
        init,
        payer = admin,
        seeds = [b"vault", usdc_mint.key().as_ref()],
        bump,
        token::mint = usdc_mint,
        token::authority = config
    )]
    pub vault_token_account: Account<'info, TokenAccount>,

    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(plan_id: String)]
pub struct CreatePlan<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,

    pub merchant: Signer<'info>,

    #[account(
        seeds = [b"config"],
        bump = config.bump
    )]
    pub config: Account<'info, ProtocolConfig>,

    #[account(
        constraint = treasury.mint == config.usdc_mint @ SnapPassError::InvalidUsdcMint
    )]
    pub treasury: Account<'info, TokenAccount>,

    #[account(
        init,
        payer = payer,
        space = MerchantPlan::SPACE,
        seeds = [b"plan", merchant.key().as_ref(), plan_id.as_bytes()],
        bump
    )]
    pub plan: Account<'info, MerchantPlan>,

    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(voucher_hash: [u8; 32])]
pub struct CreateVoucher<'info> {
    #[account(mut)]
    pub issuer: Signer<'info>,

    #[account(
        seeds = [b"config"],
        bump = config.bump
    )]
    pub config: Account<'info, ProtocolConfig>,

    #[account(
        address = config.usdc_mint @ SnapPassError::InvalidUsdcMint
    )]
    pub usdc_mint: Account<'info, Mint>,

    #[account(
        mut,
        constraint = issuer_token_account.mint == config.usdc_mint @ SnapPassError::InvalidUsdcMint
    )]
    pub issuer_token_account: Account<'info, TokenAccount>,

    #[account(
        mut,
        seeds = [b"vault", config.usdc_mint.as_ref()],
        bump = config.vault_bump,
        constraint = vault_token_account.mint == config.usdc_mint @ SnapPassError::InvalidUsdcMint
    )]
    pub vault_token_account: Account<'info, TokenAccount>,

    #[account(
        init,
        payer = issuer,
        space = VoucherAccount::SPACE,
        seeds = [b"voucher", voucher_hash.as_ref()],
        bump
    )]
    pub voucher: Account<'info, VoucherAccount>,

    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

/// Note on Relayer Role-Pinning:
/// Account slot 0 is `payer` (Relayer fee payer).
/// Account slot 1 is `owner` (Ephemeral browser wallet or user wallet).
#[derive(Accounts)]
#[instruction(voucher_hash: [u8; 32], secret_code: String, spending_limit: u64, card_ttl_secs: i64)]
pub struct ClaimVoucherToCard<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,

    pub owner: Signer<'info>,

    #[account(
        mut,
        seeds = [b"voucher", voucher_hash.as_ref()],
        bump = voucher.bump
    )]
    pub voucher: Account<'info, VoucherAccount>,

    #[account(
        init_if_needed,
        payer = payer,
        space = TempCardAccount::SPACE,
        seeds = [b"card", owner.key().as_ref()],
        bump
    )]
    pub card: Account<'info, TempCardAccount>,

    pub system_program: Program<'info, System>,
}

/// Note on Relayer Role-Pinning:
/// Account slot 0 is `payer` (Relayer fee payer).
/// Account slot 1 is `owner` (Card owner / `payer_wallet`).
#[derive(Accounts)]
#[instruction(plan_id: String)]
pub struct UnlockPlan<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,

    pub owner: Signer<'info>,

    #[account(
        seeds = [b"config"],
        bump = config.bump
    )]
    pub config: Account<'info, ProtocolConfig>,

    #[account(
        address = config.usdc_mint @ SnapPassError::InvalidUsdcMint
    )]
    pub usdc_mint: Account<'info, Mint>,

    #[account(
        mut,
        seeds = [b"card", owner.key().as_ref()],
        bump = card.bump,
        has_one = owner @ SnapPassError::UnauthorizedCardOwner
    )]
    pub card: Account<'info, TempCardAccount>,

    /// CHECK: Validated via `plan.merchant == merchant.key()` and PDA seeds
    pub merchant: UncheckedAccount<'info>,

    #[account(
        seeds = [b"plan", merchant.key().as_ref(), plan_id.as_bytes()],
        bump = plan.bump,
        has_one = merchant
    )]
    pub plan: Account<'info, MerchantPlan>,

    #[account(
        mut,
        seeds = [b"vault", config.usdc_mint.as_ref()],
        bump = config.vault_bump,
        constraint = vault_token_account.mint == config.usdc_mint @ SnapPassError::InvalidUsdcMint
    )]
    pub vault_token_account: Account<'info, TokenAccount>,

    #[account(
        mut,
        address = plan.treasury @ SnapPassError::InvalidTreasuryAccount,
        constraint = merchant_treasury_token.mint == config.usdc_mint @ SnapPassError::InvalidUsdcMint
    )]
    pub merchant_treasury_token: Account<'info, TokenAccount>,

    #[account(
        init_if_needed,
        payer = payer,
        space = EntitlementPass::SPACE,
        seeds = [b"entitlement", owner.key().as_ref(), merchant.key().as_ref(), plan_id.as_bytes()],
        bump
    )]
    pub entitlement: Account<'info, EntitlementPass>,

    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

/// Note on Relayer Role-Pinning:
/// Account slot 0 is `payer` (Relayer fee payer).
/// Account slot 1 is `owner` (Card owner).
#[derive(Accounts)]
pub struct CloseCard<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,

    pub owner: Signer<'info>,

    #[account(
        seeds = [b"config"],
        bump = config.bump
    )]
    pub config: Account<'info, ProtocolConfig>,

    #[account(
        mut,
        seeds = [b"card", owner.key().as_ref()],
        bump = card.bump,
        has_one = owner @ SnapPassError::UnauthorizedCardOwner
    )]
    pub card: Account<'info, TempCardAccount>,

    #[account(
        mut,
        seeds = [b"vault", config.usdc_mint.as_ref()],
        bump = config.vault_bump,
        constraint = vault_token_account.mint == config.usdc_mint @ SnapPassError::InvalidUsdcMint
    )]
    pub vault_token_account: Account<'info, TokenAccount>,

    #[account(
        mut,
        constraint = refund_token_account.mint == config.usdc_mint @ SnapPassError::InvalidUsdcMint
    )]
    pub refund_token_account: Account<'info, TokenAccount>,

    pub token_program: Program<'info, Token>,
}

// ============================================================================
// PDA State Accounts (Exact Byte-Level SPACE Constants)
// ============================================================================

#[account]
pub struct ProtocolConfig {
    pub admin: Pubkey,     // 32
    pub usdc_mint: Pubkey, // 32
    pub vault_bump: u8,    // 1
    pub bump: u8,          // 1
}
impl ProtocolConfig {
    pub const SPACE: usize = 8 + 32 + 32 + 1 + 1; // 74 bytes
}

#[account]
pub struct MerchantPlan {
    pub merchant: Pubkey,     // 32
    pub treasury: Pubkey,     // 32
    pub plan_id: String,      // 4 + 32 = 36
    pub tier: String,         // 4 + 16 = 20
    pub feature_tag: String,  // 4 + 32 = 36
    pub price_usdc: u64,      // 8
    pub duration_secs: i64,   // 8
    pub active: bool,         // 1
    pub bump: u8,             // 1
}
impl MerchantPlan {
    pub const SPACE: usize = 8 + 32 + 32 + (4 + 32) + (4 + 16) + (4 + 32) + 8 + 8 + 1 + 1; // 182 bytes
}

#[account]
pub struct VoucherAccount {
    pub issuer: Pubkey,         // 32
    pub amount: u64,            // 8
    pub voucher_hash: [u8; 32], // 32
    pub is_claimed: bool,       // 1
    pub expires_at: i64,        // 8
    pub bump: u8,               // 1
}
impl VoucherAccount {
    pub const SPACE: usize = 8 + 32 + 8 + 32 + 1 + 8 + 1; // 90 bytes
}

#[account]
pub struct TempCardAccount {
    pub owner: Pubkey,       // 32
    pub balance: u64,        // 8
    pub spending_limit: u64, // 8
    pub expires_at: i64,     // 8
    pub is_active: bool,     // 1
    pub bump: u8,            // 1
}
impl TempCardAccount {
    pub const SPACE: usize = 8 + 32 + 8 + 8 + 8 + 1 + 1; // 66 bytes
}

#[account]
pub struct EntitlementPass {
    pub payer_wallet: Pubkey,   // 32
    pub merchant: Pubkey,       // 32
    pub plan_id: String,        // 4 + 32 = 36
    pub tier: String,           // 4 + 16 = 20
    pub feature_tag: String,    // 4 + 32 = 36
    pub expires_at: i64,        // 8
    pub active: bool,           // 1
    pub receipt_hash: [u8; 32], // 32
    pub bump: u8,               // 1
}
impl EntitlementPass {
    pub const SPACE: usize = 8 + 32 + 32 + (4 + 32) + (4 + 16) + (4 + 32) + 8 + 1 + 32 + 1; // 206 bytes
}

// ============================================================================
// Anchor Events
// ============================================================================

#[event]
pub struct ProtocolInitialized {
    pub admin: Pubkey,
    pub usdc_mint: Pubkey,
    pub vault: Pubkey,
}

#[event]
pub struct PlanCreated {
    pub merchant: Pubkey,
    pub treasury: Pubkey,
    pub plan_id: String,
    pub tier: String,
    pub feature_tag: String,
    pub price_usdc: u64,
    pub duration_secs: i64,
}

#[event]
pub struct VoucherCreated {
    pub issuer: Pubkey,
    pub voucher_hash: [u8; 32],
    pub amount: u64,
    pub expires_at: i64,
}

#[event]
pub struct VoucherClaimed {
    pub voucher_hash: [u8; 32],
    pub owner: Pubkey,
    pub amount: u64,
    pub new_balance: u64,
    pub spending_limit: u64,
    pub expires_at: i64,
}

#[event]
pub struct EntitlementGranted {
    pub payer_wallet: Pubkey,
    pub merchant: Pubkey,
    pub plan_id: String,
    pub feature_tag: String,
    pub price_paid: u64,
    pub expires_at: i64,
    pub receipt_hash: [u8; 32],
}

#[event]
pub struct CardClosed {
    pub owner: Pubkey,
    pub refund_destination: Pubkey,
    pub refunded_amount: u64,
    pub timestamp: i64,
}

// ============================================================================
// Custom Program Errors (0x1770+)
// ============================================================================

#[error_code]
pub enum SnapPassError {
    #[msg("Invalid Mock-USDC Mint or token account mint mismatch.")]
    InvalidUsdcMint, // 6000 (0x1770)
    #[msg("Voucher has already been claimed.")]
    VoucherAlreadyClaimed, // 6001 (0x1771)
    #[msg("Voucher has expired.")]
    VoucherExpired, // 6002 (0x1772)
    #[msg("Provided secret code does not match the voucher SHA-256 commitment.")]
    InvalidSecretCode, // 6003 (0x1773)
    #[msg("Temporary virtual card is inactive or closed.")]
    CardInactive, // 6004 (0x1774)
    #[msg("Plan price exceeds temporary card spending limit.")]
    ExceedsSpendingLimit, // 6005 (0x1775)
    #[msg("Insufficient temporary card balance for this plan.")]
    InsufficientCardBalance, // 6006 (0x1776)
    #[msg("Temporary virtual card has expired.")]
    CardExpired, // 6007 (0x1777)
    #[msg("Merchant plan is not active.")]
    PlanInactive, // 6008 (0x1778)
    #[msg("Caller is not the authorized owner of this temporary card.")]
    UnauthorizedCardOwner, // 6009 (0x1779)
    #[msg("Merchant treasury token account does not match plan configuration.")]
    InvalidTreasuryAccount, // 6010 (0x177a)
    #[msg("Plan ID must be between 1 and 32 bytes.")]
    InvalidPlanIdLength, // 6011 (0x177b)
    #[msg("Tier label must be between 1 and 16 bytes.")]
    InvalidTierLength, // 6012 (0x177c)
    #[msg("Feature tag must be between 1 and 32 bytes.")]
    InvalidFeatureTagLength, // 6013 (0x177d)
    #[msg("Amount must be strictly greater than zero.")]
    InvalidAmount, // 6014 (0x177e)
    #[msg("Duration must be strictly greater than zero.")]
    InvalidDuration, // 6015 (0x177f)
    #[msg("Expiration timestamp must be in the future.")]
    InvalidExpiration, // 6016 (0x1780)
    #[msg("Checked arithmetic overflow.")]
    MathOverflow, // 6017 (0x1781)
    #[msg("Checked arithmetic underflow.")]
    MathUnderflow, // 6018 (0x1782)
}
