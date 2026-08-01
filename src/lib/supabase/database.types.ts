export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never;
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      graphql: {
        Args: {
          extensions?: Json;
          operationName?: string;
          query?: string;
          variables?: Json;
        };
        Returns: Json;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
  public: {
    Tables: {
      draft_events: {
        Row: {
          actor_id: string;
          created_at: string;
          data: Json;
          draft_id: string;
          event_type: string;
          id: number;
          state_version: number;
        };
        Insert: {
          actor_id: string;
          created_at?: string;
          data?: Json;
          draft_id: string;
          event_type: string;
          id?: never;
          state_version: number;
        };
        Update: {
          actor_id?: string;
          created_at?: string;
          data?: Json;
          draft_id?: string;
          event_type?: string;
          id?: never;
          state_version?: number;
        };
        Relationships: [
          {
            foreignKeyName: "draft_events_actor_id_fkey";
            columns: ["actor_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["user_id"];
          },
          {
            foreignKeyName: "draft_events_draft_id_fkey";
            columns: ["draft_id"];
            isOneToOne: false;
            referencedRelation: "drafts";
            referencedColumns: ["id"];
          },
        ];
      };
      draft_members: {
        Row: {
          clan_rank: string;
          display_name: string;
          draft_id: string;
          group_color: string | null;
          id: string;
          imported_at: string;
          is_included: boolean;
          normalized_name: string;
          points: number;
          source_member_id: string | null;
          source_present: boolean;
          updated_at: string;
          username: string;
          wom_player_id: number;
        };
        Insert: {
          clan_rank: string;
          display_name: string;
          draft_id: string;
          group_color?: string | null;
          id?: string;
          imported_at?: string;
          is_included?: boolean;
          normalized_name: string;
          points?: number;
          source_member_id?: string | null;
          source_present?: boolean;
          updated_at?: string;
          username: string;
          wom_player_id: number;
        };
        Update: {
          clan_rank?: string;
          display_name?: string;
          draft_id?: string;
          group_color?: string | null;
          id?: string;
          imported_at?: string;
          is_included?: boolean;
          normalized_name?: string;
          points?: number;
          source_member_id?: string | null;
          source_present?: boolean;
          updated_at?: string;
          username?: string;
          wom_player_id?: number;
        };
        Relationships: [
          {
            foreignKeyName: "draft_members_draft_id_fkey";
            columns: ["draft_id"];
            isOneToOne: false;
            referencedRelation: "drafts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "draft_members_source_member_id_fkey";
            columns: ["source_member_id"];
            isOneToOne: false;
            referencedRelation: "draft_members";
            referencedColumns: ["id"];
          },
        ];
      };
      drafts: {
        Row: {
          active_team_id: string | null;
          completed_at: string | null;
          created_at: string;
          created_by: string;
          id: string;
          import_source: string;
          name: string;
          next_pick_number: number;
          parent_draft_id: string | null;
          slug: string;
          snapshot_refreshed_at: string | null;
          started_at: string | null;
          state_version: number;
          status: Database["public"]["Enums"]["draft_status"];
          team_count: number;
          updated_at: string;
          wom_group_id: number;
          wom_group_name: string;
        };
        Insert: {
          active_team_id?: string | null;
          completed_at?: string | null;
          created_at?: string;
          created_by: string;
          id?: string;
          import_source?: string;
          name: string;
          next_pick_number?: number;
          parent_draft_id?: string | null;
          slug: string;
          snapshot_refreshed_at?: string | null;
          started_at?: string | null;
          state_version?: number;
          status?: Database["public"]["Enums"]["draft_status"];
          team_count: number;
          updated_at?: string;
          wom_group_id: number;
          wom_group_name: string;
        };
        Update: {
          active_team_id?: string | null;
          completed_at?: string | null;
          created_at?: string;
          created_by?: string;
          id?: string;
          import_source?: string;
          name?: string;
          next_pick_number?: number;
          parent_draft_id?: string | null;
          slug?: string;
          snapshot_refreshed_at?: string | null;
          started_at?: string | null;
          state_version?: number;
          status?: Database["public"]["Enums"]["draft_status"];
          team_count?: number;
          updated_at?: string;
          wom_group_id?: number;
          wom_group_name?: string;
        };
        Relationships: [
          {
            foreignKeyName: "drafts_active_team_same_draft_fkey";
            columns: ["active_team_id", "id"];
            isOneToOne: false;
            referencedRelation: "teams";
            referencedColumns: ["id", "draft_id"];
          },
          {
            foreignKeyName: "drafts_parent_draft_id_fkey";
            columns: ["parent_draft_id"];
            isOneToOne: false;
            referencedRelation: "drafts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "drafts_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["user_id"];
          },
        ];
      };
      picks: {
        Row: {
          draft_id: string;
          id: string;
          made_at: string;
          made_by: string;
          member_id: string;
          pick_number: number;
          team_id: string;
          void_reason: string | null;
          voided_at: string | null;
          voided_by: string | null;
        };
        Insert: {
          draft_id: string;
          id?: string;
          made_at?: string;
          made_by: string;
          member_id: string;
          pick_number: number;
          team_id: string;
          void_reason?: string | null;
          voided_at?: string | null;
          voided_by?: string | null;
        };
        Update: {
          draft_id?: string;
          id?: string;
          made_at?: string;
          made_by?: string;
          member_id?: string;
          pick_number?: number;
          team_id?: string;
          void_reason?: string | null;
          voided_at?: string | null;
          voided_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "picks_draft_id_fkey";
            columns: ["draft_id"];
            isOneToOne: false;
            referencedRelation: "drafts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "picks_made_by_fkey";
            columns: ["made_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["user_id"];
          },
          {
            foreignKeyName: "picks_member_same_draft_fkey";
            columns: ["member_id", "draft_id"];
            isOneToOne: false;
            referencedRelation: "draft_members";
            referencedColumns: ["id", "draft_id"];
          },
          {
            foreignKeyName: "picks_team_same_draft_fkey";
            columns: ["team_id", "draft_id"];
            isOneToOne: false;
            referencedRelation: "teams";
            referencedColumns: ["id", "draft_id"];
          },
          {
            foreignKeyName: "picks_voided_by_fkey";
            columns: ["voided_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["user_id"];
          },
        ];
      };
      profiles: {
        Row: {
          avatar_url: string | null;
          created_at: string;
          discord_global_name: string | null;
          discord_user_id: string;
          discord_username: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          avatar_url?: string | null;
          created_at?: string;
          discord_global_name?: string | null;
          discord_user_id: string;
          discord_username: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          avatar_url?: string | null;
          created_at?: string;
          discord_global_name?: string | null;
          discord_user_id?: string;
          discord_username?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      teams: {
        Row: {
          captain_member_id: string | null;
          captain_user_id: string | null;
          color: string | null;
          created_at: string;
          draft_id: string;
          id: string;
          name: string;
          slot: number;
          updated_at: string;
        };
        Insert: {
          captain_member_id?: string | null;
          captain_user_id?: string | null;
          color?: string | null;
          created_at?: string;
          draft_id: string;
          id?: string;
          name: string;
          slot: number;
          updated_at?: string;
        };
        Update: {
          captain_member_id?: string | null;
          captain_user_id?: string | null;
          color?: string | null;
          created_at?: string;
          draft_id?: string;
          id?: string;
          name?: string;
          slot?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "teams_captain_member_same_draft_fkey";
            columns: ["captain_member_id", "draft_id"];
            isOneToOne: false;
            referencedRelation: "draft_members";
            referencedColumns: ["id", "draft_id"];
          },
          {
            foreignKeyName: "teams_captain_user_id_fkey";
            columns: ["captain_user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["user_id"];
          },
          {
            foreignKeyName: "teams_draft_id_fkey";
            columns: ["draft_id"];
            isOneToOne: false;
            referencedRelation: "drafts";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      assign_captain: {
        Args: {
          p_expected_version: number;
          p_member_id: string;
          p_team_id: string;
          p_user_id: string;
        };
        Returns: Json;
      };
      create_draft: {
        Args: {
          p_name: string;
          p_slug: string;
          p_team_count: number;
          p_wom_group_id: number;
          p_wom_group_name: string;
        };
        Returns: Json;
      };
      create_subdraft: {
        Args: {
          p_name: string;
          p_parent_draft_id: string;
          p_slug: string;
          p_team_count: number;
        };
        Returns: Json;
      };
      create_text_draft: {
        Args: {
          p_members: Json;
          p_name: string;
          p_slug: string;
          p_team_count: number;
        };
        Returns: Json;
      };
      delete_draft: {
        Args: { p_draft_id: string; p_expected_version: number };
        Returns: Json;
      };
      is_current_user_admin: { Args: never; Returns: boolean };
      make_pick: {
        Args: {
          p_draft_id: string;
          p_expected_version: number;
          p_member_id: string;
        };
        Returns: Json;
      };
      pause_draft: {
        Args: { p_draft_id: string; p_expected_version: number };
        Returns: Json;
      };
      refresh_draft_roster: {
        Args: {
          p_draft_id: string;
          p_expected_version: number;
          p_group_id: number;
          p_group_name: string;
          p_members: Json;
        };
        Returns: Json;
      };
      reset_draft: {
        Args: { p_draft_id: string; p_expected_version: number };
        Returns: Json;
      };
      resume_draft: {
        Args: { p_draft_id: string; p_expected_version: number };
        Returns: Json;
      };
      set_active_team: {
        Args: {
          p_draft_id: string;
          p_expected_version: number;
          p_team_id: string;
        };
        Returns: Json;
      };
      set_members_included: {
        Args: {
          p_draft_id: string;
          p_expected_version: number;
          p_included: boolean;
          p_member_ids: string[];
        };
        Returns: Json;
      };
      set_member_points: {
        Args: {
          p_draft_id: string;
          p_expected_version: number;
          p_member_id: string;
          p_points: number;
        };
        Returns: Json;
      };
      skip_active_team: {
        Args: { p_draft_id: string; p_expected_version: number };
        Returns: Json;
      };
      start_draft: {
        Args: { p_draft_id: string; p_expected_version: number };
        Returns: Json;
      };
      sync_my_profile: {
        Args: never;
        Returns: {
          avatar_url: string | null;
          created_at: string;
          discord_global_name: string | null;
          discord_user_id: string;
          discord_username: string;
          updated_at: string;
          user_id: string;
        };
        SetofOptions: {
          from: "*";
          to: "profiles";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      undo_last_pick: {
        Args: { p_draft_id: string; p_expected_version: number };
        Returns: Json;
      };
      update_team: {
        Args: {
          p_color: string;
          p_expected_version: number;
          p_name: string;
          p_team_id: string;
        };
        Returns: Json;
      };
    };
    Enums: {
      draft_status: "setup" | "live" | "paused" | "completed";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<
  keyof Database,
  "public"
>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      draft_status: ["setup", "live", "paused", "completed"],
    },
  },
} as const;
