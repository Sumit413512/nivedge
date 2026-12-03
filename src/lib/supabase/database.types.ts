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
      development_expert_applications: {
        Row: {
          applicant_id: string
          disclosure: string
          display_name: string
          id: string
          registration_number: string
          registration_type: string
          submitted_at: string
        }
        Insert: {
          applicant_id: string
          disclosure: string
          display_name: string
          id?: string
          registration_number: string
          registration_type: string
          submitted_at?: string
        }
        Update: {
          applicant_id?: string
          disclosure?: string
          display_name?: string
          id?: string
          registration_number?: string
          registration_type?: string
          submitted_at?: string
        }
        Relationships: []
      }
      development_expert_decisions: {
        Row: {
          application_id: string
          decided_at: string
          decision: string
          id: string
          reason: string
          registration_checked: boolean
          reviewer_id: string
        }
        Insert: {
          application_id: string
          decided_at?: string
          decision: string
          id?: string
          reason: string
          registration_checked?: boolean
          reviewer_id: string
        }
        Update: {
          application_id?: string
          decided_at?: string
          decision?: string
          id?: string
          reason?: string
          registration_checked?: boolean
          reviewer_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "development_expert_decisions_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "development_expert_applications"
            referencedColumns: ["id"]
          },
        ]
      }
      development_opportunity_drafts: {
        Row: {
          author_id: string
          created_at: string
          expert_application_id: string
          id: string
          paper_direction: string | null
          paper_market: string | null
          review_reason: string | null
          reviewed_at: string | null
          reviewer_id: string | null
          revision: number
          risks: string
          state: string
          submitted_at: string | null
          symbol: string
          thesis: string
          title: string
          withdrawal_reason: string | null
          withdrawn_at: string | null
          withdrawn_by: string | null
        }
        Insert: {
          author_id: string
          created_at?: string
          expert_application_id: string
          id?: string
          paper_direction?: string | null
          paper_market?: string | null
          review_reason?: string | null
          reviewed_at?: string | null
          reviewer_id?: string | null
          revision?: number
          risks: string
          state?: string
          submitted_at?: string | null
          symbol: string
          thesis: string
          title: string
          withdrawal_reason?: string | null
          withdrawn_at?: string | null
          withdrawn_by?: string | null
        }
        Update: {
          author_id?: string
          created_at?: string
          expert_application_id?: string
          id?: string
          paper_direction?: string | null
          paper_market?: string | null
          review_reason?: string | null
          reviewed_at?: string | null
          reviewer_id?: string | null
          revision?: number
          risks?: string
          state?: string
          submitted_at?: string | null
          symbol?: string
          thesis?: string
          title?: string
          withdrawal_reason?: string | null
          withdrawn_at?: string | null
          withdrawn_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "development_opportunity_drafts_expert_application_id_fkey"
            columns: ["expert_application_id"]
            isOneToOne: false
            referencedRelation: "development_expert_applications"
            referencedColumns: ["id"]
          },
        ]
      }
      development_opportunity_publications: {
        Row: {
          author_name: string
          expert_application_id: string
          id: string
          paper_direction: string | null
          paper_market: string | null
          published_at: string
          risks: string
          symbol: string
          thesis: string
          title: string
          withdrawn_at: string | null
        }
        Insert: {
          author_name: string
          expert_application_id: string
          id: string
          paper_direction?: string | null
          paper_market?: string | null
          published_at: string
          risks: string
          symbol: string
          thesis: string
          title: string
          withdrawn_at?: string | null
        }
        Update: {
          author_name?: string
          expert_application_id?: string
          id?: string
          paper_direction?: string | null
          paper_market?: string | null
          published_at?: string
          risks?: string
          symbol?: string
          thesis?: string
          title?: string
          withdrawn_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "development_opportunity_publications_expert_application_id_fkey"
            columns: ["expert_application_id"]
            isOneToOne: false
            referencedRelation: "development_expert_applications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "development_opportunity_publications_id_fkey"
            columns: ["id"]
            isOneToOne: true
            referencedRelation: "development_opportunity_drafts"
            referencedColumns: ["id"]
          },
        ]
      }
      expert_profiles: {
        Row: {
          bio: string | null
          created_at: string
          id: string
          organization_id: string
          public_name: string
          publication_status: string
          updated_at: string
        }
        Insert: {
          bio?: string | null
          created_at?: string
          id?: string
          organization_id: string
          public_name: string
          publication_status?: string
          updated_at?: string
        }
        Update: {
          bio?: string | null
          created_at?: string
          id?: string
          organization_id?: string
          public_name?: string
          publication_status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "expert_profiles_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      market_price_alerts: {
        Row: {
          alert_id: string
          created_at: string
          direction: string
          enabled: boolean
          instrument_key: Database["public"]["Enums"]["market_monitor_instrument"]
          slot: number
          target: number
          user_id: string
        }
        Insert: {
          alert_id: string
          created_at?: string
          direction: string
          enabled?: boolean
          instrument_key: Database["public"]["Enums"]["market_monitor_instrument"]
          slot: number
          target: number
          user_id?: string
        }
        Update: {
          alert_id?: string
          created_at?: string
          direction?: string
          enabled?: boolean
          instrument_key?: Database["public"]["Enums"]["market_monitor_instrument"]
          slot?: number
          target?: number
          user_id?: string
        }
        Relationships: []
      }
      market_watchlist_items: {
        Row: {
          created_at: string
          instrument_key: Database["public"]["Enums"]["market_monitor_instrument"]
          user_id: string
        }
        Insert: {
          created_at?: string
          instrument_key: Database["public"]["Enums"]["market_monitor_instrument"]
          user_id?: string
        }
        Update: {
          created_at?: string
          instrument_key?: Database["public"]["Enums"]["market_monitor_instrument"]
          user_id?: string
        }
        Relationships: []
      }
      organization_memberships: {
        Row: {
          created_at: string
          organization_id: string
          role: string
          user_id: string
        }
        Insert: {
          created_at?: string
          organization_id: string
          role: string
          user_id: string
        }
        Update: {
          created_at?: string
          organization_id?: string
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "organization_memberships_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      organizations: {
        Row: {
          created_at: string
          created_by: string
          id: string
          kind: string
          legal_name: string
          slug: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by: string
          id?: string
          kind: string
          legal_name: string
          slug: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          id?: string
          kind?: string
          legal_name?: string
          slug?: string
          updated_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          display_name: string | null
          id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          display_name?: string | null
          id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          display_name?: string | null
          id?: string
          updated_at?: string
        }
        Relationships: []
      }
      regulatory_registrations: {
        Row: {
          created_at: string
          expert_profile_id: string
          id: string
          last_verified_at: string | null
          registered_legal_name: string
          registration_number: string
          registration_type: string
          source_reference: string | null
          status: string
          updated_at: string
          valid_from: string | null
          valid_until: string | null
        }
        Insert: {
          created_at?: string
          expert_profile_id: string
          id?: string
          last_verified_at?: string | null
          registered_legal_name: string
          registration_number: string
          registration_type: string
          source_reference?: string | null
          status?: string
          updated_at?: string
          valid_from?: string | null
          valid_until?: string | null
        }
        Update: {
          created_at?: string
          expert_profile_id?: string
          id?: string
          last_verified_at?: string | null
          registered_legal_name?: string
          registration_number?: string
          registration_type?: string
          source_reference?: string | null
          status?: string
          updated_at?: string
          valid_from?: string | null
          valid_until?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "regulatory_registrations_expert_profile_id_fkey"
            columns: ["expert_profile_id"]
            isOneToOne: false
            referencedRelation: "expert_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      terms_versions: {
        Row: {
          content_sha256: string
          created_at: string
          document_type: string
          effective_at: string | null
          id: string
          status: string
          version: string
        }
        Insert: {
          content_sha256: string
          created_at?: string
          document_type: string
          effective_at?: string | null
          id?: string
          status?: string
          version: string
        }
        Update: {
          content_sha256?: string
          created_at?: string
          document_type?: string
          effective_at?: string | null
          id?: string
          status?: string
          version?: string
        }
        Relationships: []
      }
      user_consents: {
        Row: {
          accepted_at: string
          accepted_via: string
          id: string
          terms_version_id: string
          user_id: string
        }
        Insert: {
          accepted_at?: string
          accepted_via?: string
          id?: string
          terms_version_id: string
          user_id: string
        }
        Update: {
          accepted_at?: string
          accepted_via?: string
          id?: string
          terms_version_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_consents_terms_version_id_fkey"
            columns: ["terms_version_id"]
            isOneToOne: false
            referencedRelation: "terms_versions"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      read_development_paper_portfolio: { Args: Record<PropertyKey, never>; Returns: Json }
      list_development_paper: {
        Args: {
          p_before_created_at: string
          p_before_request_id: string
          p_limit: number
        }
        Returns: Json
      }
      mutate_development_paper: {
        Args: {
          p_details: Json
          p_expected_revision: number
          p_mutation_id: string
          p_operation: string
          p_request_id: string
        }
        Returns: Json
      }
      read_development_paper: { Args: { p_request_id: string }; Returns: Json }
    }
    Enums: {
      market_monitor_instrument:
        | "NIFTY"
        | "BANKNIFTY"
        | "FINNIFTY"
        | "crypto:spot:BTCUSD"
        | "crypto:spot:ETHUSD"
        | "crypto:spot:SOLUSD"
        | "crypto:spot:XRPUSD"
        | "crypto:perpetual:BTCUSD"
        | "crypto:perpetual:ETHUSD"
        | "crypto:perpetual:SOLUSD"
        | "crypto:perpetual:XRPUSD"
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
      market_monitor_instrument: [
        "NIFTY",
        "BANKNIFTY",
        "FINNIFTY",
        "crypto:spot:BTCUSD",
        "crypto:spot:ETHUSD",
        "crypto:spot:SOLUSD",
        "crypto:spot:XRPUSD",
        "crypto:perpetual:BTCUSD",
        "crypto:perpetual:ETHUSD",
        "crypto:perpetual:SOLUSD",
        "crypto:perpetual:XRPUSD",
      ],
    },
  },
} as const

