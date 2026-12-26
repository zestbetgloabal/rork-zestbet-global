/* eslint-disable */
// AUTO-GENERATED — DO NOT EDIT
// Run migrations to regenerate.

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
    PostgrestVersion: "17.2"
  }
  public: {
    Tables: {
      bet_winners: {
        Row: {
          bet_id: string
          payout: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          bet_id: string
          payout?: number
          user_id: string
        }
        Update: {
          bet_id?: string
          payout?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bet_winners_bet_id_fkey"
            columns: ["bet_id"]
            isOneToOne: false
            referencedRelation: "bets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bet_winners_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      bets: {
        Row: {
          category: string | null
          charity_amount: number
          claimed_at: string | null
          completed_at: string | null
          created_at: string | null
          creator_claim: string | null
          creator_confirmed: boolean
          creator_id: string
          crew_id: string | null
          description: string | null
          disputed_at: string | null
          due_notified_at: string | null
          expires_at: string | null
          forfeit: string | null
          id: string
          invite_code: string | null
          kind: string
          opponent_claim: string | null
          opponent_confirmed: boolean
          opponent_id: string | null
          pool_options: string[] | null
          pool_result: string | null
          result: string | null
          stake: number
          stake_type: string
          status: string
          title: string
          visibility: string
          winner_id: string | null
          bet_people: string[] | null
        }
        ComputedFields: "bet_people"
        Insert: {
          category?: string | null
          charity_amount?: number
          claimed_at?: string | null
          completed_at?: string | null
          created_at?: string | null
          creator_claim?: string | null
          creator_confirmed?: boolean
          creator_id: string
          crew_id?: string | null
          description?: string | null
          disputed_at?: string | null
          due_notified_at?: string | null
          expires_at?: string | null
          forfeit?: string | null
          id?: string
          invite_code?: string | null
          kind?: string
          opponent_claim?: string | null
          opponent_confirmed?: boolean
          opponent_id?: string | null
          pool_options?: string[] | null
          pool_result?: string | null
          result?: string | null
          stake?: number
          stake_type?: string
          status?: string
          title: string
          visibility?: string
          winner_id?: string | null
        }
        Update: {
          category?: string | null
          charity_amount?: number
          claimed_at?: string | null
          completed_at?: string | null
          created_at?: string | null
          creator_claim?: string | null
          creator_confirmed?: boolean
          creator_id?: string
          crew_id?: string | null
          description?: string | null
          disputed_at?: string | null
          due_notified_at?: string | null
          expires_at?: string | null
          forfeit?: string | null
          id?: string
          invite_code?: string | null
          kind?: string
          opponent_claim?: string | null
          opponent_confirmed?: boolean
          opponent_id?: string | null
          pool_options?: string[] | null
          pool_result?: string | null
          result?: string | null
          stake?: number
          stake_type?: string
          status?: string
          title?: string
          visibility?: string
          winner_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "bets_creator_id_fkey"
            columns: ["creator_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bets_crew_id_fkey"
            columns: ["crew_id"]
            isOneToOne: false
            referencedRelation: "crews"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bets_opponent_id_fkey"
            columns: ["opponent_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bets_winner_id_fkey"
            columns: ["winner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      blocks: {
        Row: {
          blocked_id: string
          blocker_id: string
          created_at: string
        }
        ComputedFields: never
        Insert: {
          blocked_id: string
          blocker_id: string
          created_at?: string
        }
        Update: {
          blocked_id?: string
          blocker_id?: string
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "blocks_blocked_id_fkey"
            columns: ["blocked_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "blocks_blocker_id_fkey"
            columns: ["blocker_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      contact_messages: {
        Row: {
          created_at: string
          email: string
          handled_at: string | null
          id: string
          message: string
          name: string
          subject: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          handled_at?: string | null
          id?: string
          message: string
          name: string
          subject: string
          user_id?: string
        }
        Update: {
          created_at?: string
          email?: string
          handled_at?: string | null
          id?: string
          message?: string
          name?: string
          subject?: string
          user_id?: string
        }
        Relationships: []
      }
      crew_members: {
        Row: {
          crew_id: string
          joined_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          crew_id: string
          joined_at?: string
          user_id: string
        }
        Update: {
          crew_id?: string
          joined_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "crew_members_crew_id_fkey"
            columns: ["crew_id"]
            isOneToOne: false
            referencedRelation: "crews"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crew_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      crews: {
        Row: {
          created_at: string
          creator_id: string | null
          id: string
          invite_code: string
          name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          creator_id?: string | null
          id?: string
          invite_code: string
          name: string
        }
        Update: {
          created_at?: string
          creator_id?: string | null
          id?: string
          invite_code?: string
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "crews_creator_id_fkey"
            columns: ["creator_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      honor_debts: {
        Row: {
          bet_id: string
          created_at: string
          creditor_id: string
          debtor_id: string
          id: string
          item: string
          redeemed_at: string | null
        }
        ComputedFields: never
        Insert: {
          bet_id: string
          created_at?: string
          creditor_id: string
          debtor_id: string
          id?: string
          item: string
          redeemed_at?: string | null
        }
        Update: {
          bet_id?: string
          created_at?: string
          creditor_id?: string
          debtor_id?: string
          id?: string
          item?: string
          redeemed_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "honor_debts_bet_id_fkey"
            columns: ["bet_id"]
            isOneToOne: false
            referencedRelation: "bets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "honor_debts_creditor_id_fkey"
            columns: ["creditor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "honor_debts_debtor_id_fkey"
            columns: ["debtor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      pool_entries: {
        Row: {
          bet_id: string
          created_at: string
          tip: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          bet_id: string
          created_at?: string
          tip: string
          user_id: string
        }
        Update: {
          bet_id?: string
          created_at?: string
          tip?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pool_entries_bet_id_fkey"
            columns: ["bet_id"]
            isOneToOne: false
            referencedRelation: "bets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pool_entries_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          bio: string | null
          charity_donated: number
          coins: number
          created_at: string | null
          honor_wins: number
          id: string
          last_daily_bonus: string | null
          total_bets: number
          username: string | null
          wins: number
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          bio?: string | null
          charity_donated?: number
          coins?: number
          created_at?: string | null
          honor_wins?: number
          id: string
          last_daily_bonus?: string | null
          total_bets?: number
          username?: string | null
          wins?: number
        }
        Update: {
          avatar_url?: string | null
          bio?: string | null
          charity_donated?: number
          coins?: number
          created_at?: string | null
          honor_wins?: number
          id?: string
          last_daily_bonus?: string | null
          total_bets?: number
          username?: string | null
          wins?: number
        }
        Relationships: []
      }
      push_settings: {
        Row: {
          enabled: boolean
          token: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          enabled?: boolean
          token?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          enabled?: boolean
          token?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "push_settings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      reports: {
        Row: {
          bet_id: string | null
          created_at: string
          handled_at: string | null
          id: string
          reason: string
          reported_user_id: string | null
          reporter_id: string | null
          snapshot: string | null
        }
        ComputedFields: never
        Insert: {
          bet_id?: string | null
          created_at?: string
          handled_at?: string | null
          id?: string
          reason: string
          reported_user_id?: string | null
          reporter_id?: string | null
          snapshot?: string | null
        }
        Update: {
          bet_id?: string | null
          created_at?: string
          handled_at?: string | null
          id?: string
          reason?: string
          reported_user_id?: string | null
          reporter_id?: string | null
          snapshot?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "reports_reporter_id_fkey"
            columns: ["reporter_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      store_purchases: {
        Row: {
          coins: number
          created_at: string
          product_id: string
          transaction_id: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          coins: number
          created_at?: string
          product_id: string
          transaction_id: string
          user_id?: string | null
        }
        Update: {
          coins?: number
          created_at?: string
          product_id?: string
          transaction_id?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "store_purchases_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      transactions: {
        Row: {
          amount: number
          created_at: string | null
          description: string | null
          id: string
          type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string | null
          description?: string | null
          id?: string
          type: string
          user_id: string
        }
        Update: {
          amount?: number
          created_at?: string | null
          description?: string | null
          id?: string
          type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "transactions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      admin_decide: {
        Args: { p_bet: string; p_result: string }
        Returns: undefined
      }
      bet_people: {
        Args: {
          b: Omit<
            Database["public"]["Tables"]["bets"]["Row"],
            Database["public"]["Tables"]["bets"]["ComputedFields"]
          >
        }
        Returns: string[]
      }
      blocked_between: { Args: { a: string; b: string }; Returns: boolean }
      buy_coin_package: { Args: { p_package: string }; Returns: number }
      can_see_bet: { Args: { p_bet: string }; Returns: boolean }
      cancel_zest_bet: { Args: { bet_id: string }; Returns: undefined }
      claim_daily_bonus: { Args: Record<PropertyKey, never>; Returns: number }
      clear_push_token: { Args: Record<PropertyKey, never>; Returns: undefined }
      create_crew: { Args: { p_name: string }; Returns: string }
      create_zest_bet: {
        Args: {
          p_category: string
          p_crew_id?: string
          p_description: string
          p_expires_at: string
          p_forfeit?: string
          p_kind?: string
          p_options?: string[]
          p_stake: number
          p_stake_type?: string
          p_tip?: string
          p_title: string
          p_visibility: string
        }
        Returns: Json
      }
      credit_store_purchase: {
        Args: { p_product: string; p_transaction: string; p_user: string }
        Returns: boolean
      }
      crew_admin: { Args: { p_crew: string }; Returns: string }
      crew_ranking: {
        Args: { p_crew: string; p_month?: boolean }
        Returns: {
          avatar_url: string
          honor_wins: number
          net_coins: number
          user_id: string
          username: string
          wins: number
        }[]
      }
      decide_pool: {
        Args: { p_bet: string; p_result: string }
        Returns: undefined
      }
      delete_account: { Args: Record<PropertyKey, never>; Returns: undefined }
      drop_member: {
        Args: { p_crew: string; p_user: string }
        Returns: undefined
      }
      finish_duel: {
        Args: { p_bet: string; p_result: string }
        Returns: undefined
      }
      finish_pool: {
        Args: { p_bet: string; p_result: string }
        Returns: undefined
      }
      get_bet_by_code: { Args: { p_code: string }; Returns: Json }
      is_crew_member: { Args: { p_crew: string }; Returns: boolean }
      is_pool_participant: { Args: { p_bet: string }; Returns: boolean }
      join_crew: { Args: { p_code: string }; Returns: string }
      join_pool: { Args: { p_bet: string; p_tip: string }; Returns: undefined }
      join_zest_bet: {
        Args: { bet_id: string; p_code?: string }
        Returns: undefined
      }
      leave_crew: { Args: { p_crew: string }; Returns: undefined }
      new_invite_code: { Args: Record<PropertyKey, never>; Returns: string }
      notify_due_bets: { Args: Record<PropertyKey, never>; Returns: number }
      redeem_honor_debt: { Args: { p_id: string }; Returns: undefined }
      refund_bet: {
        Args: { p_bet: string; p_reason: string }
        Returns: undefined
      }
      regenerate_crew_code: { Args: { p_crew: string }; Returns: string }
      remove_member: {
        Args: { p_crew: string; p_user: string }
        Returns: undefined
      }
      report_content: {
        Args: { p_bet: string; p_reason: string; p_user: string }
        Returns: undefined
      }
      report_result: {
        Args: { p_bet: string; p_result: string }
        Returns: string
      }
      send_push: {
        Args: {
          p_bet: string
          p_body: string
          p_title: string
          p_users: string[]
        }
        Returns: undefined
      }
      set_block: {
        Args: { p_blocked: boolean; p_user: string }
        Returns: undefined
      }
      set_push: {
        Args: { p_enabled: boolean; p_token?: string }
        Returns: undefined
      }
      settle_due_bets: { Args: Record<PropertyKey, never>; Returns: number }
    }
    Enums: {
      [_ in never]: never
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
    Enums: {},
  },
} as const
