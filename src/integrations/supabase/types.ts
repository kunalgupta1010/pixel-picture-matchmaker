export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      admin_settings: {
        Row: {
          id: number
          max_px_per_redemption_millipx: number
          min_redemption_px_millipx: number
          referral_claim_window_days: number
          referral_reward_minutes: number
          store_credit_liability_limit_paise: number
          updated_at: string
          welcome_bonus_minutes: number
        }
        ComputedFields: never
        Insert: {
          id?: number
          max_px_per_redemption_millipx?: number
          min_redemption_px_millipx?: number
          referral_claim_window_days?: number
          referral_reward_minutes?: number
          store_credit_liability_limit_paise?: number
          updated_at?: string
          welcome_bonus_minutes?: number
        }
        Update: {
          id?: number
          max_px_per_redemption_millipx?: number
          min_redemption_px_millipx?: number
          referral_claim_window_days?: number
          referral_reward_minutes?: number
          store_credit_liability_limit_paise?: number
          updated_at?: string
          welcome_bonus_minutes?: number
        }
        Relationships: []
      }
      audit_logs: {
        Row: {
          actor_id: string | null
          created_at: string
          details: NonNullable<Json>
          event_type: string
          id: string
          severity: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          created_at?: string
          details?: NonNullable<Json>
          event_type: string
          id?: string
          severity?: string
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          details?: NonNullable<Json>
          event_type?: string
          id?: string
          severity?: string
        }
        Relationships: [
          {
            foreignKeyName: "audit_logs_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      gaming_credit_ledger: {
        Row: {
          amount_minutes: number
          balance_after_minutes: number
          created_at: string
          entry_type: string
          id: number
          reference_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount_minutes: number
          balance_after_minutes: number
          created_at?: string
          entry_type: string
          id?: never
          reference_id?: string | null
          user_id: string
        }
        Update: {
          amount_minutes?: number
          balance_after_minutes?: number
          created_at?: string
          entry_type?: string
          id?: never
          reference_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "gaming_credit_ledger_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      gaming_credit_wallets: {
        Row: {
          balance_minutes: number
          total_earned_minutes: number
          total_used_minutes: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          balance_minutes?: number
          total_earned_minutes?: number
          total_used_minutes?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          balance_minutes?: number
          total_earned_minutes?: number
          total_used_minutes?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "gaming_credit_wallets_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      mining_sessions: {
        Row: {
          claimed_at: string | null
          deadline_at: string
          earned_millipx: number
          earned_minutes: number
          id: string
          max_session_minutes: number
          network_version: string
          rate_millipx_per_hour: number
          started_at: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          claimed_at?: string | null
          deadline_at: string
          earned_millipx?: number
          earned_minutes?: number
          id?: string
          max_session_minutes: number
          network_version: string
          rate_millipx_per_hour: number
          started_at?: string
          status?: string
          user_id: string
        }
        Update: {
          claimed_at?: string | null
          deadline_at?: string
          earned_millipx?: number
          earned_minutes?: number
          id?: string
          max_session_minutes?: number
          network_version?: string
          rate_millipx_per_hour?: number
          started_at?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "mining_sessions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      network_config: {
        Row: {
          activated_at: string
          cooldown_minutes: number
          daily_cap_minutes: number
          id: number
          max_session_minutes: number
          mining_rate_millipx_per_hour: number
          network_version: string
          tagline: string
          terms_version: string
        }
        ComputedFields: never
        Insert: {
          activated_at?: string
          cooldown_minutes?: number
          daily_cap_minutes?: number
          id?: number
          max_session_minutes?: number
          mining_rate_millipx_per_hour?: number
          network_version?: string
          tagline?: string
          terms_version?: string
        }
        Update: {
          activated_at?: string
          cooldown_minutes?: number
          daily_cap_minutes?: number
          id?: number
          max_session_minutes?: number
          mining_rate_millipx_per_hour?: number
          network_version?: string
          tagline?: string
          terms_version?: string
        }
        Relationships: []
      }
      price_history: {
        Row: {
          admin_id: string
          created_at: string
          effective_at: string
          id: string
          new_price_paise: number
          note: string | null
          previous_price_paise: number | null
        }
        ComputedFields: never
        Insert: {
          admin_id: string
          created_at?: string
          effective_at: string
          id?: string
          new_price_paise: number
          note?: string | null
          previous_price_paise?: number | null
        }
        Update: {
          admin_id?: string
          created_at?: string
          effective_at?: string
          id?: string
          new_price_paise?: number
          note?: string | null
          previous_price_paise?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "price_history_admin_id_fkey"
            columns: ["admin_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          deletion_requested_at: string | null
          display_name: string | null
          email: string | null
          id: string
          notification_prefs: NonNullable<Json>
          referral_code: string
          referred_at: string | null
          referred_by: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          deletion_requested_at?: string | null
          display_name?: string | null
          email?: string | null
          id: string
          notification_prefs?: NonNullable<Json>
          referral_code: string
          referred_at?: string | null
          referred_by?: string | null
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          deletion_requested_at?: string | null
          display_name?: string | null
          email?: string | null
          id?: string
          notification_prefs?: NonNullable<Json>
          referral_code?: string
          referred_at?: string | null
          referred_by?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_referred_by_fkey"
            columns: ["referred_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      purchase_items: {
        Row: {
          description: string
          id: string
          line_total_paise: number
          purchase_id: string
          quantity: number
          reward_id: string | null
          unit_price_paise: number
        }
        ComputedFields: never
        Insert: {
          description: string
          id?: string
          line_total_paise: number
          purchase_id: string
          quantity: number
          reward_id?: string | null
          unit_price_paise: number
        }
        Update: {
          description?: string
          id?: string
          line_total_paise?: number
          purchase_id?: string
          quantity?: number
          reward_id?: string | null
          unit_price_paise?: number
        }
        Relationships: [
          {
            foreignKeyName: "purchase_items_purchase_id_fkey"
            columns: ["purchase_id"]
            isOneToOne: false
            referencedRelation: "purchases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_items_reward_id_fkey"
            columns: ["reward_id"]
            isOneToOne: false
            referencedRelation: "rewards"
            referencedColumns: ["id"]
          },
        ]
      }
      purchases: {
        Row: {
          created_at: string
          id: string
          idempotency_key: string | null
          payment_method: string
          receipt_no: string
          refunded_at: string | null
          served_by: string | null
          status: string
          total_paise: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          idempotency_key?: string | null
          payment_method?: string
          receipt_no: string
          refunded_at?: string | null
          served_by?: string | null
          status?: string
          total_paise: number
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          idempotency_key?: string | null
          payment_method?: string
          receipt_no?: string
          refunded_at?: string | null
          served_by?: string | null
          status?: string
          total_paise?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "purchases_served_by_fkey"
            columns: ["served_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchases_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      px_ledger: {
        Row: {
          amount_millipx: number
          balance_after_millipx: number
          created_at: string
          entry_type: string
          id: number
          idempotency_key: string | null
          reference_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount_millipx: number
          balance_after_millipx: number
          created_at?: string
          entry_type: string
          id?: never
          idempotency_key?: string | null
          reference_id?: string | null
          user_id: string
        }
        Update: {
          amount_millipx?: number
          balance_after_millipx?: number
          created_at?: string
          entry_type?: string
          id?: never
          idempotency_key?: string | null
          reference_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "px_ledger_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      px_wallets: {
        Row: {
          balance_millipx: number
          total_earned_millipx: number
          total_redeemed_millipx: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          balance_millipx?: number
          total_earned_millipx?: number
          total_redeemed_millipx?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          balance_millipx?: number
          total_earned_millipx?: number
          total_redeemed_millipx?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "px_wallets_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      redemption_receipts: {
        Row: {
          created_at: string
          credit_issued_paise: number
          id: string
          idempotency_key: string | null
          price_paise_per_px: number
          price_snapshot: NonNullable<Json>
          px_amount_millipx: number
          receipt_no: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          credit_issued_paise: number
          id?: string
          idempotency_key?: string | null
          price_paise_per_px: number
          price_snapshot: NonNullable<Json>
          px_amount_millipx: number
          receipt_no: string
          user_id: string
        }
        Update: {
          created_at?: string
          credit_issued_paise?: number
          id?: string
          idempotency_key?: string | null
          price_paise_per_px?: number
          price_snapshot?: NonNullable<Json>
          px_amount_millipx?: number
          receipt_no?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "redemption_receipts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      redemption_vouchers: {
        Row: {
          code: string
          created_at: string
          expires_at: string
          id: string
          kind: string
          px_amount_millipx: number | null
          quantity: number
          redeemed_at: string | null
          redeemed_by: string | null
          reward_id: string | null
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          code?: string
          created_at?: string
          expires_at?: string
          id?: string
          kind: string
          px_amount_millipx?: number | null
          quantity?: number
          redeemed_at?: string | null
          redeemed_by?: string | null
          reward_id?: string | null
          status?: string
          user_id: string
        }
        Update: {
          code?: string
          created_at?: string
          expires_at?: string
          id?: string
          kind?: string
          px_amount_millipx?: number | null
          quantity?: number
          redeemed_at?: string | null
          redeemed_by?: string | null
          reward_id?: string | null
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "redemption_vouchers_redeemed_by_fkey"
            columns: ["redeemed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "redemption_vouchers_reward_id_fkey"
            columns: ["reward_id"]
            isOneToOne: false
            referencedRelation: "rewards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "redemption_vouchers_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      referrals: {
        Row: {
          code_used: string
          created_at: string
          id: string
          notes: string | null
          referee_id: string
          referrer_id: string
          reward_granted_at: string | null
          status: string
          verified_at: string | null
          verified_by: string | null
        }
        ComputedFields: never
        Insert: {
          code_used: string
          created_at?: string
          id?: string
          notes?: string | null
          referee_id: string
          referrer_id: string
          reward_granted_at?: string | null
          status?: string
          verified_at?: string | null
          verified_by?: string | null
        }
        Update: {
          code_used?: string
          created_at?: string
          id?: string
          notes?: string | null
          referee_id?: string
          referrer_id?: string
          reward_granted_at?: string | null
          status?: string
          verified_at?: string | null
          verified_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "referrals_referee_id_fkey"
            columns: ["referee_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "referrals_referrer_id_fkey"
            columns: ["referrer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "referrals_verified_by_fkey"
            columns: ["verified_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      rewards: {
        Row: {
          category: string
          created_at: string
          description: string
          id: string
          is_active: boolean
          payment_type: string
          price_paise: number | null
          px_price_millipx: number | null
          stock: number
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category: string
          created_at?: string
          description?: string
          id?: string
          is_active?: boolean
          payment_type: string
          price_paise?: number | null
          px_price_millipx?: number | null
          stock?: number
          title: string
          updated_at?: string
        }
        Update: {
          category?: string
          created_at?: string
          description?: string
          id?: string
          is_active?: boolean
          payment_type?: string
          price_paise?: number | null
          px_price_millipx?: number | null
          stock?: number
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      staff_actions: {
        Row: {
          action: string
          actor_id: string
          after_value: Json | null
          before_value: Json | null
          created_at: string
          id: string
          note: string | null
          target_id: string | null
          target_type: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id: string
          after_value?: Json | null
          before_value?: Json | null
          created_at?: string
          id?: string
          note?: string | null
          target_id?: string | null
          target_type: string
        }
        Update: {
          action?: string
          actor_id?: string
          after_value?: Json | null
          before_value?: Json | null
          created_at?: string
          id?: string
          note?: string | null
          target_id?: string | null
          target_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "staff_actions_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      store_credit_ledger: {
        Row: {
          amount_paise: number
          balance_after_paise: number
          created_at: string
          description: string | null
          entry_type: string
          id: number
          idempotency_key: string | null
          reference_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount_paise: number
          balance_after_paise: number
          created_at?: string
          description?: string | null
          entry_type: string
          id?: never
          idempotency_key?: string | null
          reference_id?: string | null
          user_id: string
        }
        Update: {
          amount_paise?: number
          balance_after_paise?: number
          created_at?: string
          description?: string | null
          entry_type?: string
          id?: never
          idempotency_key?: string | null
          reference_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "store_credit_ledger_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      store_credit_wallets: {
        Row: {
          balance_paise: number
          total_issued_paise: number
          total_spent_paise: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          balance_paise?: number
          total_issued_paise?: number
          total_spent_paise?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          balance_paise?: number
          total_issued_paise?: number
          total_spent_paise?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "store_credit_wallets_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          granted_by: string | null
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          granted_by?: string | null
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          granted_by?: string | null
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      current_px_price: {
        Row: {
          effective_at: string | null
          price_paise_per_px: number | null
        }
        ComputedFields: never
        Relationships: []
      }
    }
    Functions: {
      admin_update_settings: {
        Args: {
          p_max_px_per_redemption_millipx?: number
          p_min_redemption_px_millipx?: number
          p_referral_claim_window_days?: number
          p_referral_reward_minutes?: number
          p_store_credit_liability_limit_paise?: number
          p_welcome_bonus_minutes?: number
        }
        Returns: {
          id: number
          max_px_per_redemption_millipx: number
          min_redemption_px_millipx: number
          referral_claim_window_days: number
          referral_reward_minutes: number
          store_credit_liability_limit_paise: number
          updated_at: string
          welcome_bonus_minutes: number
        }
        SetofOptions: {
          from: "*"
          to: "admin_settings"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      admin_upsert_reward: {
        Args: {
          p_category?: string
          p_description?: string
          p_is_active?: boolean
          p_payment_type?: string
          p_price_paise?: number
          p_px_price_millipx?: number
          p_reward_id?: string
          p_stock?: number
          p_title?: string
        }
        Returns: {
          category: string
          created_at: string
          description: string
          id: string
          is_active: boolean
          payment_type: string
          price_paise: number | null
          px_price_millipx: number | null
          stock: number
          title: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "rewards"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      cancel_account_deletion: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      claim_mining_session: {
        Args: Record<PropertyKey, never>
        Returns: {
          claimed_at: string | null
          deadline_at: string
          earned_millipx: number
          earned_minutes: number
          id: string
          max_session_minutes: number
          network_version: string
          rate_millipx_per_hour: number
          started_at: string
          status: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "mining_sessions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      claim_referral: {
        Args: { p_code: string }
        Returns: {
          code_used: string
          created_at: string
          id: string
          notes: string | null
          referee_id: string
          referrer_id: string
          reward_granted_at: string | null
          status: string
          verified_at: string | null
          verified_by: string | null
        }
        SetofOptions: {
          from: "*"
          to: "referrals"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      current_price_paise: { Args: Record<PropertyKey, never>; Returns: number }
      generate_referral_code: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      get_admin_stats: { Args: Record<PropertyKey, never>; Returns: Json }
      get_mining_streak: { Args: Record<PropertyKey, never>; Returns: number }
      grant_role: {
        Args: {
          p_role: Database["public"]["Enums"]["app_role"]
          p_user_id: string
        }
        Returns: undefined
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_staff_member: { Args: Record<PropertyKey, never>; Returns: boolean }
      price_change_preview: {
        Args: { p_new_price_paise: number }
        Returns: Json
      }
      publish_price: {
        Args: {
          p_effective_at: string
          p_new_price_paise: number
          p_note?: string
        }
        Returns: {
          admin_id: string
          created_at: string
          effective_at: string
          id: string
          new_price_paise: number
          note: string | null
          previous_price_paise: number | null
        }
        SetofOptions: {
          from: "*"
          to: "price_history"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      purchase_reward: {
        Args: {
          p_idempotency_key?: string
          p_quantity: number
          p_reward_id: string
        }
        Returns: {
          created_at: string
          id: string
          idempotency_key: string | null
          payment_method: string
          receipt_no: string
          refunded_at: string | null
          served_by: string | null
          status: string
          total_paise: number
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "purchases"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      redeem_px: {
        Args: { p_idempotency_key?: string; p_px_millipx: number }
        Returns: {
          created_at: string
          credit_issued_paise: number
          id: string
          idempotency_key: string | null
          price_paise_per_px: number
          price_snapshot: NonNullable<Json>
          px_amount_millipx: number
          receipt_no: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "redemption_receipts"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      refund_purchase: {
        Args: { p_purchase_id: string }
        Returns: {
          created_at: string
          id: string
          idempotency_key: string | null
          payment_method: string
          receipt_no: string
          refunded_at: string | null
          served_by: string | null
          status: string
          total_paise: number
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "purchases"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      request_account_deletion: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      revoke_role: {
        Args: {
          p_role: Database["public"]["Enums"]["app_role"]
          p_user_id: string
        }
        Returns: undefined
      }
      staff_redeem_gaming_minutes: {
        Args: { p_minutes: number; p_user_id: string }
        Returns: {
          balance_minutes: number
          total_earned_minutes: number
          total_used_minutes: number
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "gaming_credit_wallets"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      staff_redeem_voucher: {
        Args: { p_code: string }
        Returns: {
          code: string
          created_at: string
          expires_at: string
          id: string
          kind: string
          px_amount_millipx: number | null
          quantity: number
          redeemed_at: string | null
          redeemed_by: string | null
          reward_id: string | null
          status: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "redemption_vouchers"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      staff_spend_store_credit: {
        Args: {
          p_amount_paise: number
          p_description: string
          p_idempotency_key?: string
          p_user_id: string
        }
        Returns: {
          created_at: string
          id: string
          idempotency_key: string | null
          payment_method: string
          receipt_no: string
          refunded_at: string | null
          served_by: string | null
          status: string
          total_paise: number
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "purchases"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      start_mining_session: {
        Args: Record<PropertyKey, never>
        Returns: {
          claimed_at: string | null
          deadline_at: string
          earned_millipx: number
          earned_minutes: number
          id: string
          max_session_minutes: number
          network_version: string
          rate_millipx_per_hour: number
          started_at: string
          status: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "mining_sessions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      verify_referral: {
        Args: { p_notes?: string; p_referral_id: string }
        Returns: {
          code_used: string
          created_at: string
          id: string
          notes: string | null
          referee_id: string
          referrer_id: string
          reward_granted_at: string | null
          status: string
          verified_at: string | null
          verified_by: string | null
        }
        SetofOptions: {
          from: "*"
          to: "referrals"
          isOneToOne: true
          isSetofReturn: false
        }
      }
    }
    Enums: {
      app_role: "admin" | "staff" | "moderator" | "user"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "staff", "moderator", "user"],
    },
  },
} as const
